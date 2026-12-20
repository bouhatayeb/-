import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface GroundedSource {
  title?: string;
  url: string;
}

interface LiveLeaderSummary {
  code: string;
  headOfState?: string;
  headOfStateTitle?: string;
  headOfStateStart?: string;
  headOfStateImage?: string;
  headOfStateBirth?: string;
  headOfStateParty?: string;
  headOfGov?: string;
  headOfGovTitle?: string;
  headOfGovStart?: string;
  headOfGovImage?: string;
  source: 'wikidata' | 'search';
  updatedAt: string;
}

interface CachedItem<T> {
  data: T;
  timestamp: number;
}

const LEADERS_TTL_MS = 6 * 60 * 60 * 1000;
const DOSSIER_TTL_MS = 12 * 60 * 60 * 1000;

let leadersCache: {
  data: Record<string, LiveLeaderSummary>;
  syncedAt: string | null;
  source: string;
  timestamp: number;
  error?: string;
} = {
  data: {},
  syncedAt: null,
  source: 'wikidata',
  timestamp: 0,
};

let activeSyncPromise: Promise<void> | null = null;
const dossierCache = new Map<string, CachedItem<Record<string, unknown>>>();
const compareCache = new Map<string, CachedItem<Record<string, unknown>>>();

const COUNTRY_CODE_RE = /^[A-Z]{2}$/;

function sanitizeText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function getCurrentArabicDate(): string {
  return new Date().toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function extractSourcesFromInteraction(interaction: unknown): GroundedSource[] {
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];
  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps ?? [];

  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
              if (!seen.has(ann.url)) {
                seen.add(ann.url);
                sources.push({
                  url: ann.url,
                  title: typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 12);
}

function parseJsonPayload<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(withoutFence) as T;
  } catch {
    const startIdx = withoutFence.indexOf('{');
    const endIdx = withoutFence.lastIndexOf('}');
    if (startIdx !== -1 && endIdx > startIdx) {
      return JSON.parse(withoutFence.slice(startIdx, endIdx + 1)) as T;
    }
    throw new Error('تعذّر تحليل البيانات المسترجعة بصيغة JSON.');
  }
}

function handleGeminiError(err: unknown, res: Response, fallbackMessage: string) {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    res.status(503).json({
      error: 'يرجى التحقق من مفتاح API في لوحة الإعدادات (Settings > Secrets) للمتابعة.',
      code: 'API_KEY_ERROR',
    });
    return;
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    res.status(429).json({
      error: 'تم تجاوز حد الطلبات مؤقتاً. يرجى الانتظار قليلاً والمحاولة مجدداً.',
      code: 'RATE_LIMIT',
    });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'مفتاح GEMINI_API_KEY غير مفعّل في بيئة الخادم. يرجى إعداده في لوحة Secrets.',
      code: 'MISSING_API_KEY',
    });
    return;
  }
  res.status(502).json({
    error: fallbackMessage,
    code: 'UPSTREAM_ERROR',
  });
}

async function runSparql(query: string, timeoutMs = 18000): Promise<Array<Record<string, { value?: string }>>> {
  const endpoint = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      headers: {
        Accept: 'application/sparql-results+json',
        'User-Agent': 'WorldLeadersAtlasArabic/1.0 (https://aistudio.google.com)',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Wikidata HTTP ${response.status}`);
    }
    const json = (await response.json()) as {
      results?: { bindings?: Array<Record<string, { value?: string }>> };
    };
    return json.results?.bindings ?? [];
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchWikidataLeaders(): Promise<void> {
  const hosQuery = `
SELECT DISTINCT ?iso ?hosLabel ?hosImg ?hosBirth ?hosPartyLabel WHERE {
  ?country wdt:P297 ?iso ; wdt:P35 ?hos .
  { ?country wdt:P31 wd:Q3624078 . } UNION { VALUES ?iso { "PS" "VA" "TW" "XK" } }
  OPTIONAL { ?hos wdt:P18 ?hosImg . }
  OPTIONAL { ?hos wdt:P569 ?hosBirth . }
  OPTIONAL { ?hos wdt:P102 ?hosParty . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "ar,en". }
}
LIMIT 400
`.trim();

  const hogQuery = `
SELECT DISTINCT ?iso ?hogLabel ?hogImg WHERE {
  ?country wdt:P297 ?iso ; wdt:P6 ?hog .
  { ?country wdt:P31 wd:Q3624078 . } UNION { VALUES ?iso { "PS" "VA" "TW" "XK" } }
  OPTIONAL { ?hog wdt:P18 ?hogImg . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "ar,en". }
}
LIMIT 400
`.trim();

  const isQid = (v?: string) => !v || /^Q\d+$/.test(v);

  try {
    const [hosRows, hogRows] = await Promise.all([
      runSparql(hosQuery),
      runSparql(hogQuery).catch(() => [] as Array<Record<string, { value?: string }>>),
    ]);

    const nowIso = new Date().toISOString();
    const map: Record<string, LiveLeaderSummary> = { ...leadersCache.data };

    for (const row of hosRows) {
      const code = row.iso?.value?.toUpperCase();
      if (!code || !COUNTRY_CODE_RE.test(code)) continue;
      const hosName = row.hosLabel?.value;
      if (isQid(hosName)) continue;

      const existing = map[code];
      const hosImg = row.hosImg?.value ? row.hosImg.value.replace(/^http:\/\//, 'https://') : undefined;
      const hosBirth = row.hosBirth?.value ? row.hosBirth.value.slice(0, 10) : undefined;
      const hosParty = row.hosPartyLabel?.value;

      if (existing && existing.source === 'search' && existing.headOfState) {
        if (!existing.headOfStateImage && hosImg) existing.headOfStateImage = hosImg;
        if (!existing.headOfStateBirth && hosBirth) existing.headOfStateBirth = hosBirth;
        continue;
      }

      map[code] = {
        code,
        headOfState: hosName,
        headOfStateImage: hosImg ?? existing?.headOfStateImage,
        headOfStateBirth: hosBirth ?? existing?.headOfStateBirth,
        headOfStateParty: !isQid(hosParty) ? hosParty : existing?.headOfStateParty,
        headOfGov: existing?.headOfGov,
        headOfGovImage: existing?.headOfGovImage,
        source: existing?.source === 'search' ? 'search' : 'wikidata',
        updatedAt: nowIso,
      };
    }

    for (const row of hogRows) {
      const code = row.iso?.value?.toUpperCase();
      if (!code || !COUNTRY_CODE_RE.test(code)) continue;
      const hogName = row.hogLabel?.value;
      if (isQid(hogName)) continue;

      const existing = map[code];
      const hogImg = row.hogImg?.value ? row.hogImg.value.replace(/^http:\/\//, 'https://') : undefined;

      if (existing) {
        if (existing.source !== 'search' || !existing.headOfGov) {
          existing.headOfGov = hogName;
        }
        if (!existing.headOfGovImage && hogImg) {
          existing.headOfGovImage = hogImg;
        }
      } else {
        map[code] = {
          code,
          headOfGov: hogName,
          headOfGovImage: hogImg,
          source: 'wikidata',
          updatedAt: nowIso,
        };
      }
    }

    leadersCache = {
      data: map,
      syncedAt: nowIso,
      source: 'wikidata',
      timestamp: Date.now(),
      error: undefined,
    };
  } catch (err) {
    leadersCache = {
      ...leadersCache,
      timestamp: Date.now() - LEADERS_TTL_MS + 5 * 60 * 1000,
      error: err instanceof Error ? err.message : 'Wikidata sync unavailable',
    };
  }
}

async function ensureLeadersSynced(force = false): Promise<void> {
  const isStale = Date.now() - leadersCache.timestamp > LEADERS_TTL_MS;
  if (!force && !isStale && Object.keys(leadersCache.data).length > 0) {
    return;
  }
  if (activeSyncPromise) {
    await activeSyncPromise;
    return;
  }
  activeSyncPromise = fetchWikidataLeaders().finally(() => {
    activeSyncPromise = null;
  });
  await activeSyncPromise;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/leaders', async (req: Request, res: Response) => {
  try {
    const force = req.query.refresh === '1';
    await ensureLeadersSynced(force);
    res.json({
      leaders: leadersCache.data,
      syncedAt: leadersCache.syncedAt,
      count: Object.keys(leadersCache.data).length,
      source: leadersCache.source,
      error: leadersCache.error,
    });
  } catch {
    res.status(500).json({
      leaders: leadersCache.data,
      syncedAt: leadersCache.syncedAt,
      count: Object.keys(leadersCache.data).length,
      source: leadersCache.source,
      error: 'تعذرت مزامنة قائمة القادة في الوقت الحالي.',
    });
  }
});

app.post('/api/dossier', async (req: Request, res: Response) => {
  const code = sanitizeText(req.body?.code, 4).toUpperCase();
  const nameAr = sanitizeText(req.body?.nameAr, 100);
  const officialNameAr = sanitizeText(req.body?.officialNameAr, 150);
  const nameEn = sanitizeText(req.body?.nameEn, 100);
  const capitalAr = sanitizeText(req.body?.capitalAr, 100);
  const systemLabelAr = sanitizeText(req.body?.systemLabelAr, 120);
  const forceRefresh = req.body?.forceRefresh === true;

  if (!COUNTRY_CODE_RE.test(code) || !nameAr || !nameEn) {
    res.status(400).json({ error: 'بيانات الدولة غير مكتملة أو غير صالحة.' });
    return;
  }

  const cached = dossierCache.get(code);
  if (!forceRefresh && cached && Date.now() - cached.timestamp < DOSSIER_TTL_MS) {
    res.json(cached.data);
    return;
  }

  const todayStr = getCurrentArabicDate();
  const isoDate = new Date().toISOString().slice(0, 10);

  const systemInstruction = `أنت باحث سياسي ودستوري وموسوعي محايد ودقيق جداً متخصص في رؤساء الدول والحكومات والأنظمة الدستورية العالمية.
التاريخ اليوم هو ${isoDate} (${todayStr}).
مهمتك: البحث الحي عبر Google Search للتحقق من أحدث المعلومات الفعلية والحقيقية (دون تخمين أو اعتماد على معلومات قديمة) عن الدولة المطلوبة ورئيس الدولة الحالي ورئيس الحكومة الحالي إن وجد.
أجب **فقط** بكائن JSON صالح بدون أي نص إضافي قبله أو بعده وبدون علامات markdown.
استخدم لغة عربية فصحى رفيعة ودقيقة ومحايدة وشاملة ومعمقة وموضحة.
تأكد من دقة أسماء القادة الحاليين حتى تاريخ اليوم ${isoDate}، وإذا كان هناك تغيير حديث (انتخابات أو تعيين أو انتقال سلطة) فاذكر الاسم الأحدث وتاريخ تولي المنصب الفعلي.`;

  const prompt = `أعد ملفاً موسوعياً شاملاً ودقيقاً ومعمقاً باللغة العربية عن:
الدولة: ${nameAr} (${officialNameAr || nameAr}) — ${nameEn}
العاصمة: ${capitalAr || 'غير محددة'}
النظام الأساسي المعروف: ${systemLabelAr || 'غير محدد'}
التاريخ المرجعي للتحقق: ${isoDate}

تحقق أولاً عبر البحث عن:
1. من هو رئيس الدولة الفعلي الحالي (Head of State) حتى ${isoDate}؟ ومتى تولى المنصب ومن هو سلفه؟
2. من هو رئيس الحكومة / رئيس الوزراء الحالي (Head of Government) حتى ${isoDate}؟
3. أحدث التطورات السياسية والدستورية والانتخابية الجارية في البلاد.

ثم أرجع كائن JSON مطابقاً تماماً للبنية التالية:
{
  "code": "${code}",
  "verifiedDate": "${todayStr}",
  "summaryOverview": "فقرة افتتاحية شاملة ومركزة تشرح موقع الدولة وأهميتها السياسية والجيوسياسية ووضعها الراهن في 3-4 جمل.",
  "countryProfile": {
    "officialFullName": "الاسم الرسمي الكامل للدولة باللغة العربية والأصلية",
    "capitalAndMainCities": "العاصمة الإدارية والسياسية وأهم المدن الكبرى",
    "geographyAndStrategicLocation": "الموقع الجغرافي والحدود والأهمية الاستراتيجية والممرات المائية",
    "populationDetails": "عدد السكان الأحدث تقريباً ومعدل النمو والتركز السكاني",
    "areaDetails": "المساحة الإجمالية بالكيلومتر المربع وترتيبها أو خصائصها التضاريسية",
    "languagesAndDemographics": "اللغات الرسمية والتركيب العرقي والديني والثقافي بدقة واحترام",
    "currencyAndEconomy": "العملة الرسمية وطبيعة الاقتصاد والقطاعات الرئيسية",
    "gdpEstimate": "الناتج المحلي الإجمالي التقريبي (اسمي أو تعادل قوة شرائية) ودور الدولة اقتصادياً",
    "nationalDayAndIndependence": "تاريخ الاستقلال أو التأسيس والعيد الوطني",
    "internationalMemberships": "أهم العضويات الإقليمية والدولية (الأمم المتحدة، التحالفات، التكتلات الاقتصادية)"
  },
  "politicalSystem": {
    "systemType": "التصنيف الدستوري الدقيق لنظام الحكم",
    "constitutionSummary": "تاريخ الدستور الحالي وأبرز مبادئه وتعديلاته المهمة",
    "executiveBranch": "هيكلة السلطة التنفيذية وتوزيعها بين رئيس الدولة والحكومة",
    "legislativeBranch": "البرلمان (مجلس واحد أم مجلسان، الأسماء، عدد الأعضاء، مدة الدورة)",
    "judicialBranch": "النظام القضائي وأعلى محكمة دستورية ومستوى الاستقلالية",
    "electionOrSuccessionMechanism": "آلية انتخاب الرئيس أو قواعد ولاية العهد/التوريث وتشكيل الحكومات",
    "actualPowersOfHeadOfState": "شرح عميق لصلاحيات رئيس الدولة الفعلية مقارنة بالصلاحيات الشرفية",
    "checksAndBalances": "آليات التوازن والرقابة بين السلطات وحدود السلطة التنفيذية"
  },
  "headOfState": {
    "fullName": "الاسم الكامل الدقيق لرئيس الدولة الحالي",
    "officialTitle": "اللقب الدستوري الرسمي للمنصب",
    "inOfficeSince": "تاريخ تولي المنصب الفعلي (يوم/شهر/سنة إن توفر)",
    "birthDateAndAge": "تاريخ الميلاد والعمر الحالي التقريبي",
    "birthPlace": "مكان الولادة والنشأة",
    "politicalParty": "الحزب أو التوجه السياسي أو مستقل/ملكي",
    "termLengthAndLimits": "مدة الولاية وعدد الولاية المسموح بها أو حكم مدى الحياة/وراثي",
    "howAssumedOffice": "كيف وصل إلى السلطة (انتخاب مباشر، برلمان، ولاية عهد، انتقال)",
    "predecessor": "اسم سلفه المباشر وفترة حكمه",
    "educationAndCareer": "الخلفية التعليمية والأكاديمية والمسيرة المهنية والسياسية السابقة",
    "biographyDetailed": "سيرة ذاتية تحليلية معمقة ومحايدة في فقرتين واضحتين (200-320 كلمة).",
    "keyPoliciesAndAchievements": ["سياسة أو قرار محوري 1", "سياسة أو قرار محوري 2", "سياسة أو قرار محوري 3", "سياسة أو قرار محوري 4"],
    "challengesAndCriticisms": ["تحدٍ أو ملف نقدي 1", "تحدٍ أو ملف نقدي 2", "تحدٍ أو ملف نقدي 3"],
    "internationalStanding": "موقفه في السياسة الخارجية وعلاقاته الدولية المحورية"
  },
  "headOfGovernment": {
    "isSeparateRole": true,
    "fullName": "الاسم الكامل لرئيس الوزراء/الحكومة (أو نفس اسم رئيس الدولة إن كان المنصب واحداً)",
    "officialTitle": "اللقب الرسمي للمنصب",
    "inOfficeSince": "تاريخ التعيين",
    "politicalParty": "الحزب أو التحالف",
    "roleExplanation": "شرح دقيق للفارق العملي والدستوري بين صلاحيات رئيس الحكومة وصلاحيات رئيس الدولة في هذه الدولة"
  },
  "historicalContext": {
    "briefHistory": "سرد تاريخي مكثف ومعمق يوضح نشأة الدولة الحديثة والتحولات الكبرى التي صاغت نظامها الراهن",
    "modernTurningPoints": ["محطة تاريخية حديثة 1", "محطة تاريخية حديثة 2", "محطة تاريخية حديثة 3"],
    "currentGeopoliticalChallenges": ["تحدٍ جيوسياسي أو اقتصادي 1", "تحدٍ 2", "تحدٍ 3"],
    "regionalAndGlobalAlliances": "أبرز التحالفات الاستراتيجية والملفات الإقليمية"
  },
  "recentDevelopments": ["تطور حديث موثق 1", "تطور حديث موثق 2", "تطور حديث موثق 3"]
}`;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: prompt,
      system_instruction: systemInstruction,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const rawText = interaction.output_text ?? '';
    if (!rawText.trim()) {
      res.status(502).json({ error: 'لم يرجع الخادم محتوى لهذه الدولة، يرجى إعادة المحاولة.' });
      return;
    }

    const parsed = parseJsonPayload<Record<string, unknown>>(rawText);
    const sources = extractSourcesFromInteraction(interaction);

    const payload = {
      ...parsed,
      code,
      verifiedDate: typeof parsed.verifiedDate === 'string' ? parsed.verifiedDate : todayStr,
      sources,
    };

    dossierCache.set(code, { data: payload, timestamp: Date.now() });

    // Update live leaders summary cache with newly verified leader data
    const hos = parsed.headOfState as Record<string, unknown> | undefined;
    const hog = parsed.headOfGovernment as Record<string, unknown> | undefined;
    if (hos && typeof hos.fullName === 'string' && hos.fullName.trim()) {
      const prev = leadersCache.data[code];
      leadersCache.data[code] = {
        ...prev,
        code,
        headOfState: hos.fullName.trim(),
        headOfStateTitle: typeof hos.officialTitle === 'string' ? hos.officialTitle.trim() : prev?.headOfStateTitle,
        headOfStateStart: typeof hos.inOfficeSince === 'string' ? hos.inOfficeSince.trim() : prev?.headOfStateStart,
        headOfStateParty: typeof hos.politicalParty === 'string' ? hos.politicalParty.trim() : prev?.headOfStateParty,
        headOfGov:
          hog && hog.isSeparateRole !== false && typeof hog.fullName === 'string'
            ? hog.fullName.trim()
            : prev?.headOfGov,
        headOfGovTitle:
          hog && typeof hog.officialTitle === 'string' ? hog.officialTitle.trim() : prev?.headOfGovTitle,
        headOfGovStart:
          hog && typeof hog.inOfficeSince === 'string' ? hog.inOfficeSince.trim() : prev?.headOfGovStart,
        source: 'search',
        updatedAt: new Date().toISOString(),
      };
    }

    res.json(payload);
  } catch (err) {
    handleGeminiError(err, res, 'تعذّر جلب الملف الموسوعي الموثق حالياً. يرجى المحاولة مرة أخرى.');
  }
});

app.post('/api/research', async (req: Request, res: Response) => {
  const code = sanitizeText(req.body?.code, 4).toUpperCase();
  const nameAr = sanitizeText(req.body?.nameAr, 100);
  const nameEn = sanitizeText(req.body?.nameEn, 100);
  const currentLeaderName = sanitizeText(req.body?.currentLeaderName, 140);
  const question = sanitizeText(req.body?.question, 800);

  if (!COUNTRY_CODE_RE.test(code) || !nameAr || !question) {
    res.status(400).json({ error: 'يرجى كتابة سؤال واضح عن الدولة أو رئيسها.' });
    return;
  }

  const isoDate = new Date().toISOString().slice(0, 10);
  const systemInstruction = `أنت باحث سياسي وتاريخي ودستوري محايد ودقيق جداً. التاريخ اليوم ${isoDate}.
أجب باللغة العربية الفصحى الواضحة والعميقة والمنظمة في فقرات موجزة ونقاط عند الحاجة (دون استخدام عناوين markdown معقدة مثل ### أو جداول).
تحقق دائماً عبر Google Search من صحة المعلومات الحديثة.`;

  const prompt = `سؤال بحثي حول دولة ${nameAr} (${nameEn})${currentLeaderName ? ` — رئيس الدولة الحالي المسجل: ${currentLeaderName}` : ''}:
${question}`;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: prompt,
      system_instruction: systemInstruction,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const answer = interaction.output_text?.trim() || 'لم تتوفر إجابة كافية في المصادر الحالية.';
    const sources = extractSourcesFromInteraction(interaction);
    res.json({ answer, sources, timestamp: new Date().toISOString() });
  } catch (err) {
    handleGeminiError(err, res, 'تعذّر تنفيذ البحث المعمّق حالياً.');
  }
});

app.post('/api/compare', async (req: Request, res: Response) => {
  const codeA = sanitizeText(req.body?.codeA, 4).toUpperCase();
  const nameArA = sanitizeText(req.body?.nameArA, 100);
  const nameEnA = sanitizeText(req.body?.nameEnA, 100);
  const codeB = sanitizeText(req.body?.codeB, 4).toUpperCase();
  const nameArB = sanitizeText(req.body?.nameArB, 100);
  const nameEnB = sanitizeText(req.body?.nameEnB, 100);

  if (!COUNTRY_CODE_RE.test(codeA) || !COUNTRY_CODE_RE.test(codeB) || codeA === codeB || !nameArA || !nameArB) {
    res.status(400).json({ error: 'يرجى اختيار دولتين مختلفتين للمقارنة.' });
    return;
  }

  const pairKey = [codeA, codeB].sort().join('_');
  const cached = compareCache.get(pairKey);
  if (cached && Date.now() - cached.timestamp < DOSSIER_TTL_MS) {
    res.json(cached.data);
    return;
  }

  const isoDate = new Date().toISOString().slice(0, 10);
  const systemInstruction = `أنت أستاذ في القانون الدستوري المقارن والعلاقات الدولية. التاريخ اليوم ${isoDate}.
ابحث عبر Google Search للتحقق من رئيسي الدولتين الحاليين وأحدث البيانات، وأرجع **فقط** كائن JSON صالح بالعربية الفصحى بدون أي نص خارجي أو علامات markdown.`;

  const prompt = `قارن بدقة وعمق بين الدولتين ونظامي الحكم والرئيسين الحاليين حتى ${isoDate}:
الدولة الأولى: ${nameArA} (${nameEnA})
الدولة الثانية: ${nameArB} (${nameEnB})

أرجع JSON بالبنية التالية:
{
  "countryA": "${nameArA}",
  "countryB": "${nameArB}",
  "executiveComparison": "مقارنة شاملة في فقرة واضحة بين بنية السلطة التنفيذية وصلاحيات رأس الدولة في الدولتين.",
  "leadersSummary": {
    "leaderA": "الاسم الكامل واللقب وتاريخ التولي لرئيس ${nameArA}",
    "leaderB": "الاسم الكامل واللقب وتاريخ التولي لرئيس ${nameArB}",
    "tenureComparison": "مقارنة بين مسيرة وصول كل منهما للحكم ومدة الولاية المحددة دستورياً.",
    "leadershipStyleComparison": "مقارنة تحليلية محايدة بين أسلوب الحكم والأولويات الداخلية والخارجية لكل قائد."
  },
  "constitutionalDifferences": ["فارق دستوري محوري 1", "فارق دستوري محوري 2", "فارق دستوري محوري 3", "فارق دستوري محوري 4"],
  "powerBalanceComparison": "مقارنة بين دور البرلمان واستقلال القضاء والتوازنات الدستورية في كل دولة.",
  "economicAndDemographicComparison": "مقارنة مركزة في السكان والمساحة وحجم الاقتصاد ومستوى التأثير الإقليمي والدولي.",
  "bilateralRelations": "وصف دقيق لطبيعة العلاقات الدبلوماسية والتاريخية والاقتصادية بين الدولتين."
}`;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: prompt,
      system_instruction: systemInstruction,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const parsed = parseJsonPayload<Record<string, unknown>>(interaction.output_text ?? '');
    const sources = extractSourcesFromInteraction(interaction);
    const result = { ...parsed, sources };
    compareCache.set(pairKey, { data: result, timestamp: Date.now() });
    res.json(result);
  } catch (err) {
    handleGeminiError(err, res, 'تعذّر إتمام المقارنة الدستورية حالياً.');
  }
});

// Start initial background leader sync without blocking server boot
ensureLeadersSynced(false).catch(() => {});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`World Leaders Atlas server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
