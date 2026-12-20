import { useEffect, useState, useCallback, useRef } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  RefreshCw,
  Scale,
  Send,
  User,
} from 'lucide-react';
import type {
  CountryDossier,
  CountryEntry,
  LiveLeaderSummary,
  ResearchMessage,
} from '../types.ts';
import { CONTINENT_LABELS, formatArea, formatPopulation } from '../data/reference.ts';
import { CountryFlag } from './CountryFlag.tsx';

interface CountryDossierViewProps {
  country: CountryEntry;
  liveLeader?: LiveLeaderSummary;
  cachedDossier?: CountryDossier;
  onSaveDossier: (code: string, dossier: CountryDossier) => void;
  isBookmarked: boolean;
  onToggleBookmark: (code: string) => void;
  note: string;
  onSaveNote: (code: string, note: string) => void;
  onBack: () => void;
  onCompareWith: (code: string) => void;
}

const CHAPTERS = [
  { id: 'overview', num: '01', label: 'هوية الدولة' },
  { id: 'head-of-state', num: '02', label: 'رئيس الدولة' },
  { id: 'head-of-gov', num: '03', label: 'رئيس الحكومة' },
  { id: 'system', num: '04', label: 'النظام الدستوري' },
  { id: 'history', num: '05', label: 'السياق التاريخي' },
  { id: 'recent', num: '06', label: 'التطورات الراهنة' },
  { id: 'research', num: '07', label: 'البحث المعمّق' },
];

const SUGGESTED_QUESTIONS = [
  'من هو السلف المباشر وكيف جرى انتقال السلطة؟',
  'ما أبرز صلاحيات الرئيس الفعلية مقارنة بالبرلمان؟',
  'ما أهم التحولات الاقتصادية والدبلوماسية خلال العقد الأخير؟',
];

function LeaderPortrait({
  imageUrl,
  name,
  fallbackTitle,
}: {
  imageUrl?: string;
  name: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  if (!imageUrl || failed) {
    return (
      <div className="w-full aspect-[4/5] rounded-[4px] border border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6] dark:bg-[#1B1A17] flex flex-col items-center justify-center p-6 text-center">
        <User className="w-12 h-12 text-[#78716C] dark:text-[#78716C] stroke-[1.25] mb-4" aria-hidden="true" />
        <p className="font-display text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-snug">
          {name}
        </p>
        <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mt-1.5">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <div className="w-full aspect-[4/5] rounded-[4px] border border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6] dark:bg-[#1B1A17] overflow-hidden">
      <img
        src={imageUrl}
        alt={`صورة رسمية: ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-top"
      />
    </div>
  );
}

function DefinitionRow({ label, value }: { label: string; value?: string }) {
  if (!value || !value.trim()) return null;
  return (
    <div className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-4 border-b border-[#E5DFD3]/80 dark:border-[#2C2A25] last:border-b-0">
      <dt className="sm:col-span-4 text-xs font-semibold text-[#57534E] dark:text-[#A8A29E]">
        {label}
      </dt>
      <dd className="sm:col-span-8 text-sm text-[#1C1917] dark:text-[#E7E3DA] leading-relaxed">
        {value}
      </dd>
    </div>
  );
}

export function CountryDossierView({
  country,
  liveLeader,
  cachedDossier,
  onSaveDossier,
  isBookmarked,
  onToggleBookmark,
  note,
  onSaveNote,
  onBack,
  onCompareWith,
}: CountryDossierViewProps) {
  const [dossier, setDossier] = useState<CountryDossier | null>(cachedDossier ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState(note);
  const [noteSavedNotice, setNoteSavedNotice] = useState(false);
  const [messages, setMessages] = useState<ResearchMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [activeChapter, setActiveChapter] = useState('overview');
  const [readProgress, setReadProgress] = useState(0);
  const noteTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    setDraftNote(note);
  }, [note, country.code]);

  useEffect(() => {
    setDossier(cachedDossier ?? null);
    setMessages([]);
    setResearchError(null);
    setError(null);
    setActiveChapter('overview');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [country.code, cachedDossier]);

  const fetchDossier = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/dossier', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: country.code,
            nameAr: country.nameAr,
            officialNameAr: country.officialNameAr,
            nameEn: country.nameEn,
            capitalAr: country.capitalAr,
            systemLabelAr: country.systemLabelAr,
            forceRefresh,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'تعذّر جلب الملف الموسوعي لهذه الدولة.');
        }
        setDossier(data as CountryDossier);
        onSaveDossier(country.code, data as CountryDossier);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالخادم.');
      } finally {
        setLoading(false);
      }
    },
    [country, onSaveDossier]
  );

  useEffect(() => {
    if (!cachedDossier) {
      fetchDossier(false);
    }
    // Intentionally trigger only when switching country or lacking cache
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country.code]);

  useEffect(() => {
    const handleScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setReadProgress(Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)));
      }
      for (let i = CHAPTERS.length - 1; i >= 0; i--) {
        const el = document.getElementById(CHAPTERS[i].id);
        if (el && el.getBoundingClientRect().top <= 160) {
          setActiveChapter(CHAPTERS[i].id);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNoteChange = (val: string) => {
    setDraftNote(val);
    onSaveNote(country.code, val);
    setNoteSavedNotice(true);
    if (noteTimeoutRef.current) window.clearTimeout(noteTimeoutRef.current);
    noteTimeoutRef.current = window.setTimeout(() => setNoteSavedNotice(false), 1800);
  };

  const handleAsk = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? question).trim();
    if (!q || asking) return;
    setResearchError(null);
    setQuestion('');
    setAsking(true);

    const userMsg: ResearchMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: country.code,
          nameAr: country.nameAr,
          nameEn: country.nameEn,
          currentLeaderName: dossier?.headOfState?.fullName || liveLeader?.headOfState,
          question: q,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'تعذّر إتمام البحث حالياً.');
      }
      const assistantMsg: ResearchMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.answer,
        sources: data.sources,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'تعذّر تنفيذ السؤال البحثي.');
    } finally {
      setAsking(false);
    }
  };

  const displayedLeaderName =
    dossier?.headOfState?.fullName || liveLeader?.headOfState || 'قيد التحقق الموثّق…';
  const displayedLeaderTitle =
    dossier?.headOfState?.officialTitle || liveLeader?.headOfStateTitle || country.headOfStateTitleAr;
  const displayedUnStatus =
    country.unStatus === 'member'
      ? 'عضو كامل في الأمم المتحدة'
      : country.unStatus === 'observer'
        ? 'دولة مراقب في الأمم المتحدة'
        : 'كيان ذو اعتراف دولي جزئي';

  return (
    <div className="relative">
      {/* Subtle reading progress hairline */}
      <div
        aria-hidden="true"
        className="fixed top-16 inset-x-0 z-30 h-[2px] bg-transparent pointer-events-none"
      >
        <div
          className="h-full bg-[#1B3B6F] dark:bg-[#7DA3E0] transition-transform duration-150 origin-right"
          style={{ transform: `scaleX(${readProgress / 100})` }}
        />
      </div>

      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-12">
        {/* Breadcrumb & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-[#E5DFD3] dark:border-[#2C2A25]">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            <span>العودة إلى الفهرس الشامل</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onCompareWith(country.code)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-[#F5F2EB] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] hover:bg-[#F2EEE6] dark:hover:bg-[#1B1A17] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" aria-hidden="true" />
              <span>مقارنة مع دولة أخرى</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(country.code)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#1C1917] dark:text-[#F5F2EB] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] hover:bg-[#F2EEE6] dark:hover:bg-[#1B1A17] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isBookmarked ? (
                <BookmarkCheck className="w-3.5 h-3.5 text-[#1B3B6F] dark:text-[#7DA3E0]" aria-hidden="true" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isBookmarked ? 'محفوظة في مكتبتك' : 'حفظ في المحفوظات'}</span>
            </button>

            <button
              type="button"
              onClick={() => fetchDossier(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#1B3B6F] hover:bg-[#142D56] dark:bg-[#2B5393] dark:hover:bg-[#3461AB] text-[#FBF9F5] rounded-[4px] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{loading ? 'جارٍ التحديث الموثّق…' : 'تحديث والتحقق المباشر'}</span>
            </button>
          </div>
        </div>

        {/* Hero Accession Header */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pb-10 mb-8 border-b border-[#E5DFD3] dark:border-[#2C2A25]">
          <div className="lg:col-span-9 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#57534E] dark:text-[#A8A29E]">
              <span className="font-mono text-[#8A6127] dark:text-[#D4A359]">{country.isoAlpha3}</span>
              <span aria-hidden="true">·</span>
              <span>{CONTINENT_LABELS[country.continent]}</span>
              <span aria-hidden="true">·</span>
              <span>{country.subregionAr}</span>
              <span aria-hidden="true">·</span>
              <span>{displayedUnStatus}</span>
            </div>

            <div className="flex items-start gap-4">
              <CountryFlag
                code={country.code}
                title={country.nameAr}
                className="w-14 h-9 md:w-16 md:h-11 mt-1.5"
              />
              <div>
                <h1 className="font-display text-4xl md:text-5xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-tight text-balance">
                  {country.nameAr}
                </h1>
                <p className="text-base md:text-lg text-[#57534E] dark:text-[#A8A29E] mt-1">
                  {country.officialNameAr}
                </p>
                <p className="font-mono text-xs text-[#78716C] mt-1 tracking-wide" dir="ltr">
                  {country.nameEn}
                </p>
              </div>
            </div>

            <div className="pt-2">
              <p className="text-xs font-semibold text-[#8A6127] dark:text-[#D4A359] mb-1">
                {displayedLeaderTitle}
              </p>
              <p className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                {displayedLeaderName}
              </p>
              {(dossier?.headOfState?.inOfficeSince || liveLeader?.headOfStateStart) && (
                <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-1 tabular-nums">
                  في المنصب منذ: {dossier?.headOfState?.inOfficeSince || liveLeader?.headOfStateStart}
                </p>
              )}
            </div>

            {dossier?.summaryOverview && (
              <p className="text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.85] max-w-[68ch] pt-1">
                {dossier.summaryOverview}
              </p>
            )}

            {dossier?.verifiedDate && (
              <p className="text-xs text-[#78716C] dark:text-[#A8A29E] pt-1">
                آخر تحقق موسوعي موثق بالمصادر: {dossier.verifiedDate} · عدد المصادر المرفقة: <span className="tabular-nums">{dossier.sources.length}</span>
              </p>
            )}
          </div>

          <div className="lg:col-span-3 max-w-[260px] lg:max-w-none mx-auto lg:mx-0 w-full">
            <LeaderPortrait
              imageUrl={liveLeader?.headOfStateImage}
              name={displayedLeaderName}
              fallbackTitle={displayedLeaderTitle}
            />
            <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mt-2 text-center leading-relaxed">
              {country.headOfStateTitleAr} · {country.nameAr}
            </p>
          </div>
        </section>

        {/* 4-column factual strip below hero */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 mb-10 border-b border-[#E5DFD3] dark:border-[#2C2A25]">
          <div>
            <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mb-1">العاصمة</p>
            <p className="text-base font-semibold text-[#1C1917] dark:text-[#F5F2EB]">{country.capitalAr}</p>
          </div>
          <div>
            <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mb-1">نظام الحكم</p>
            <p className="text-base font-semibold text-[#1C1917] dark:text-[#F5F2EB]">{country.systemLabelAr}</p>
          </div>
          <div>
            <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mb-1">السكان التقريبي</p>
            <p className="text-base font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
              {formatPopulation(country.populationApprox)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mb-1">المساحة الإجمالية</p>
            <p className="text-base font-semibold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
              {formatArea(country.areaKm2)}
            </p>
          </div>
        </section>

        {/* Loading & Error Banners */}
        {loading && !dossier && (
          <div className="mb-10 py-14 px-6 border border-[#E5DFD3] dark:border-[#2C2A25] rounded-[4px] bg-[#FFFFFF] dark:bg-[#1B1A17] text-center">
            <RefreshCw className="w-6 h-6 mx-auto text-[#1B3B6F] dark:text-[#7DA3E0] animate-spin mb-4" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-2">
              جارٍ إعداد الملف الموسوعي الموثّق لدولة {country.nameAr}
            </h2>
            <p className="text-sm text-[#57534E] dark:text-[#A8A29E] max-w-lg mx-auto leading-relaxed">
              نسترجع حالياً أحدث بيانات رئيس الدولة الحالي ورئيس الحكومة والدستور والتطورات السياسية من المصادر المحدثة…
            </p>
          </div>
        )}

        {error && (
          <div className="mb-10 p-6 border border-[#B45309]/40 bg-[#FEF3C7]/40 dark:bg-[#451A03]/25 dark:border-[#D97706]/40 rounded-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#92400E] dark:text-[#FCD34D] mb-1">
                تنبيه عند التحقق المباشر
              </p>
              <p className="text-sm text-[#78350F] dark:text-[#FDE68A] leading-relaxed">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => fetchDossier(true)}
              className="px-4 py-2 text-xs font-medium bg-[#1C1917] dark:bg-[#F5F2EB] text-[#FBF9F5] dark:text-[#1C1917] rounded-[4px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Asymmetric 70/30 Editorial Reading Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Main Reading Column */}
          <div className="lg:col-span-8 space-y-14">
            {/* Chapter 01: Country Profile */}
            <section id="overview" className="scroll-mt-24">
              <div className="border-b border-[#1C1917]/20 dark:border-[#F5F2EB]/20 pb-3 mb-6">
                <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">01</p>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  الهوية الكاملة للدولة وخصائصها الجغرافية والاقتصادية
                </h2>
              </div>

              <dl>
                <DefinitionRow
                  label="الاسم الرسمي الكامل"
                  value={dossier?.countryProfile?.officialFullName || country.officialNameAr}
                />
                <DefinitionRow
                  label="العاصمة وأهم المدن"
                  value={dossier?.countryProfile?.capitalAndMainCities || country.capitalAr}
                />
                <DefinitionRow
                  label="الموقع والأهمية الاستراتيجية"
                  value={dossier?.countryProfile?.geographyAndStrategicLocation}
                />
                <DefinitionRow
                  label="السكان والتركيب الديموغرافي"
                  value={dossier?.countryProfile?.populationDetails || `${formatPopulation(country.populationApprox)} نسمة (تقدير)`}
                />
                <DefinitionRow
                  label="المساحة والتضاريس"
                  value={dossier?.countryProfile?.areaDetails || formatArea(country.areaKm2)}
                />
                <DefinitionRow
                  label="اللغات والهوية الثقافية"
                  value={dossier?.countryProfile?.languagesAndDemographics || country.languagesAr}
                />
                <DefinitionRow
                  label="العملة وبنية الاقتصاد"
                  value={dossier?.countryProfile?.currencyAndEconomy || `${country.currencyAr} (${country.currencyCode})`}
                />
                <DefinitionRow
                  label="الناتج المحلي الإجمالي"
                  value={dossier?.countryProfile?.gdpEstimate}
                />
                <DefinitionRow
                  label="الاستقلال والعيد الوطني"
                  value={dossier?.countryProfile?.nationalDayAndIndependence}
                />
                <DefinitionRow
                  label="العضويات الدولية والإقليمية"
                  value={dossier?.countryProfile?.internationalMemberships || displayedUnStatus}
                />
                <DefinitionRow label="رمز الاتصال الدولي" value={country.callingCode} />
              </dl>
            </section>

            {/* Chapter 02: Head of State */}
            <section id="head-of-state" className="scroll-mt-24">
              <div className="border-b border-[#1C1917]/20 dark:border-[#F5F2EB]/20 pb-3 mb-6">
                <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">02</p>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  رئيس الدولة الحالي: السيرة والصلاحيات والسياسات
                </h2>
              </div>

              {dossier?.headOfState ? (
                <div className="space-y-8">
                  <dl>
                    <DefinitionRow label="الاسم الكامل" value={dossier.headOfState.fullName} />
                    <DefinitionRow label="المنصب الدستوري الرسمي" value={dossier.headOfState.officialTitle} />
                    <DefinitionRow label="تاريخ تولي المنصب" value={dossier.headOfState.inOfficeSince} />
                    <DefinitionRow label="تاريخ الميلاد والعمر" value={dossier.headOfState.birthDateAndAge} />
                    <DefinitionRow label="مكان الولادة والنشأة" value={dossier.headOfState.birthPlace} />
                    <DefinitionRow label="الانتماء السياسي / الحزب" value={dossier.headOfState.politicalParty} />
                    <DefinitionRow label="مدة الولاية وحدودها" value={dossier.headOfState.termLengthAndLimits} />
                    <DefinitionRow label="طريقة الوصول إلى السلطة" value={dossier.headOfState.howAssumedOffice} />
                    <DefinitionRow label="السلف المباشر" value={dossier.headOfState.predecessor} />
                    <DefinitionRow label="المؤهلات والمسيرة السابقة" value={dossier.headOfState.educationAndCareer} />
                  </dl>

                  <div className="space-y-4">
                    <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                      السيرة التحليلية التفصيلية
                    </h3>
                    {dossier.headOfState.biographyDetailed
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((paragraph, i) => (
                        <p
                          key={i}
                          className="text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.9] max-w-[68ch]"
                        >
                          {paragraph}
                        </p>
                      ))}
                  </div>

                  {dossier.headOfState.keyPoliciesAndAchievements?.length > 0 && (
                    <div className="pt-4 border-t border-[#E5DFD3] dark:border-[#2C2A25]">
                      <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-4">
                        أبرز السياسات والقرارات المحورية
                      </h3>
                      <ol className="space-y-3">
                        {dossier.headOfState.keyPoliciesAndAchievements.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-3 text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-relaxed"
                          >
                            <span className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] tabular-nums mt-1 shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {dossier.headOfState.challengesAndCriticisms?.length > 0 && (
                    <div className="pt-4 border-t border-[#E5DFD3] dark:border-[#2C2A25]">
                      <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-4">
                        أبرز التحديات وملفات الجدل والنقد
                      </h3>
                      <ul className="space-y-2.5 list-disc list-inside text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-relaxed">
                        {dossier.headOfState.challengesAndCriticisms.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {dossier.headOfState.internationalStanding && (
                    <div className="py-5 px-6 rounded-[4px] border border-[#E5DFD3] dark:border-[#2C2A25] bg-[#FFFFFF] dark:bg-[#1B1A17]">
                      <h3 className="text-xs font-semibold text-[#8A6127] dark:text-[#D4A359] mb-2">
                        الموقع الدبلوماسي والسياسة الخارجية
                      </h3>
                      <p className="text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.85]">
                        {dossier.headOfState.internationalStanding}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <dl>
                  <DefinitionRow label="رئيس الدولة المسجل" value={liveLeader?.headOfState || 'بانتظار التحقق المباشر'} />
                  <DefinitionRow label="اللقب الرسمي" value={country.headOfStateTitleAr} />
                  <DefinitionRow label="تاريخ تولي المنصب" value={liveLeader?.headOfStateStart} />
                  <DefinitionRow label="تاريخ الميلاد" value={liveLeader?.headOfStateBirth} />
                  <DefinitionRow label="الانتماء السياسي" value={liveLeader?.headOfStateParty} />
                </dl>
              )}
            </section>

            {/* Chapter 03: Head of Government */}
            <section id="head-of-gov" className="scroll-mt-24">
              <div className="border-b border-[#1C1917]/20 dark:border-[#F5F2EB]/20 pb-3 mb-6">
                <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">03</p>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  رئيس الحكومة وتوزيع المهام التنفيذية
                </h2>
              </div>

              <dl>
                <DefinitionRow
                  label="الاسم الكامل"
                  value={
                    dossier?.headOfGovernment?.fullName ||
                    liveLeader?.headOfGov ||
                    country.headOfGovTitleAr
                  }
                />
                <DefinitionRow
                  label="اللقب الرسمي"
                  value={dossier?.headOfGovernment?.officialTitle || country.headOfGovTitleAr}
                />
                <DefinitionRow
                  label="تاريخ التعيين"
                  value={dossier?.headOfGovernment?.inOfficeSince || liveLeader?.headOfGovStart}
                />
                <DefinitionRow
                  label="الحزب أو التحالف"
                  value={dossier?.headOfGovernment?.politicalParty}
                />
                <DefinitionRow
                  label="العلاقة الدستورية برئيس الدولة"
                  value={
                    dossier?.headOfGovernment?.roleExplanation ||
                    'اضغط على «تحديث والتحقق المباشر» لعرض التفسير الدستوري الكامل لتقاسم الصلاحيات.'
                  }
                />
              </dl>
            </section>

            {/* Chapter 04: Political System & Constitution */}
            <section id="system" className="scroll-mt-24">
              <div className="border-b border-[#1C1917]/20 dark:border-[#F5F2EB]/20 pb-3 mb-6">
                <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">04</p>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  شرح الدستور ونظام الحكم وتوازن السلطات
                </h2>
              </div>

              <dl>
                <DefinitionRow
                  label="تصنيف نظام الحكم"
                  value={dossier?.politicalSystem?.systemType || country.systemLabelAr}
                />
                <DefinitionRow
                  label="الدستور الساري ومبادئه"
                  value={dossier?.politicalSystem?.constitutionSummary}
                />
                <DefinitionRow
                  label="السلطة التنفيذية"
                  value={dossier?.politicalSystem?.executiveBranch}
                />
                <DefinitionRow
                  label="السلطة التشريعية والبرلمان"
                  value={dossier?.politicalSystem?.legislativeBranch}
                />
                <DefinitionRow
                  label="السلطة القضائية والدستورية"
                  value={dossier?.politicalSystem?.judicialBranch}
                />
                <DefinitionRow
                  label="آلية الانتخاب أو التوريث"
                  value={dossier?.politicalSystem?.electionOrSuccessionMechanism}
                />
                <DefinitionRow
                  label="الصلاحيات الفعلية لرئيس الدولة"
                  value={dossier?.politicalSystem?.actualPowersOfHeadOfState}
                />
                <DefinitionRow
                  label="آليات الرقابة والتوازن"
                  value={dossier?.politicalSystem?.checksAndBalances}
                />
              </dl>
            </section>

            {/* Chapter 05: Historical Context */}
            {dossier?.historicalContext && (
              <section id="history" className="scroll-mt-24 space-y-6">
                <div className="border-b border-[#1C1917]/20 dark:border-[#F5F2EB]/20 pb-3">
                  <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">05</p>
                  <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                    السياق التاريخي والجيوسياسي
                  </h2>
                </div>

                <p className="text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.9] max-w-[68ch]">
                  {dossier.historicalContext.briefHistory}
                </p>

                {dossier.historicalContext.modernTurningPoints?.length > 0 && (
                  <div className="pt-2">
                    <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-3">
                      المحطات الفاصلة في التاريخ الحديث
                    </h3>
                    <ol className="space-y-2.5">
                      {dossier.historicalContext.modernTurningPoints.map((pt, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-3 text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-relaxed"
                        >
                          <span className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mt-1 shrink-0 tabular-nums">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {dossier.historicalContext.currentGeopoliticalChallenges?.length > 0 && (
                  <div className="pt-2">
                    <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-3">
                      التحديات الجيوسياسية والاقتصادية الراهنة
                    </h3>
                    <ul className="space-y-2 list-disc list-inside text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-relaxed">
                      {dossier.historicalContext.currentGeopoliticalChallenges.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {dossier.historicalContext.regionalAndGlobalAlliances && (
                  <p className="text-sm md:text-base text-[#57534E] dark:text-[#A8A29E] leading-relaxed pt-2 border-t border-[#E5DFD3] dark:border-[#2C2A25]">
                    <span className="font-semibold text-[#1C1917] dark:text-[#F5F2EB]">التحالفات الإقليمية والدولية: </span>
                    {dossier.historicalContext.regionalAndGlobalAlliances}
                  </p>
                )}
              </section>
            )}

            {/* Chapter 06: Recent Developments */}
            {dossier?.recentDevelopments && dossier.recentDevelopments.length > 0 && (
              <section id="recent" className="scroll-mt-24">
                <div className="border-b border-[#1C1917]/20 dark:border-[#F5F2EB]/20 pb-3 mb-6">
                  <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">06</p>
                  <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                    أبرز التطورات السياسية الحديثة
                  </h2>
                </div>
                <ul className="space-y-4">
                  {dossier.recentDevelopments.map((dev, i) => (
                    <li
                      key={i}
                      className="pb-4 border-b border-[#E5DFD3]/70 dark:border-[#2C2A25] last:border-b-0 text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.85]"
                    >
                      {dev}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Chapter 07: Interactive Deep Research Q&A */}
            <section id="research" className="scroll-mt-24">
              <div className="border-b border-[#1C1917]/20 dark:border-[#F5F2EB]/20 pb-3 mb-6">
                <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">07</p>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  اطرح سؤالاً بحثياً معمّقاً حول {country.nameAr}
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#A8A29E] mt-1.5">
                  اسأل عن أي تفصيل تاريخي أو دستوري أو انتخابي أو دبلوماسي يخص {country.nameAr} أو قيادتها الحالية، وسيتم البحث والتحقق المباشر من المصادر.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 mb-4">
                {SUGGESTED_QUESTIONS.map((sq) => (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleAsk(sq)}
                    disabled={asking}
                    className="text-xs px-3 py-1.5 border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#57534E] dark:text-[#A8A29E] hover:text-[#1B3B6F] hover:border-[#1B3B6F] dark:hover:text-[#7DA3E0] dark:hover:border-[#7DA3E0] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {sq}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAsk();
                }}
                className="flex gap-2 mb-6"
              >
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={`مثال: ما تاريخ العلاقات الدبلوماسية أو تفاصيل الانتخابات الأخيرة في ${country.nameAr}؟`}
                  className="flex-1 min-w-0 px-4 py-2.5 text-sm bg-[#FFFFFF] dark:bg-[#1B1A17] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#78716C]"
                />
                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B3B6F] hover:bg-[#142D56] dark:bg-[#2B5393] dark:hover:bg-[#3461AB] text-[#FBF9F5] rounded-[4px] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{asking ? 'جارٍ البحث…' : 'ابحث'}</span>
                </button>
              </form>

              {researchError && (
                <p className="text-sm text-[#991B1B] dark:text-[#FCA5A5] mb-4">{researchError}</p>
              )}

              {messages.length > 0 && (
                <div className="space-y-6">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-5 rounded-[4px] border ${
                        msg.role === 'user'
                          ? 'border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6]/70 dark:bg-[#1B1A17]'
                          : 'border-[#D6CEBE] dark:border-[#3A3730] bg-[#FFFFFF] dark:bg-[#181714]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-[#78716C] dark:text-[#A8A29E] mb-2">
                        <span className="font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                          {msg.role === 'user' ? 'سؤالك البحثي' : 'إجابة موثّقة بالمصادر'}
                        </span>
                        <span className="tabular-nums">{msg.timestamp}</span>
                      </div>
                      <div className="space-y-3 text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.85]">
                        {msg.text
                          .split(/\n+/)
                          .filter(Boolean)
                          .map((line, i) => (
                            <p key={i}>{line.replace(/^[-*•]\s*/, '• ')}</p>
                          ))}
                      </div>
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-[#E5DFD3] dark:border-[#2C2A25] flex flex-wrap gap-x-4 gap-y-2">
                          {msg.sources.map((src, sIdx) => (
                            <a
                              key={src.url}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[#1B3B6F] dark:text-[#7DA3E0] hover:underline"
                            >
                              <span>{src.title || `مصدر ${sIdx + 1}`}</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Sticky Margin Rail (30%) */}
          <aside className="lg:col-span-4 space-y-8">
            <div className="lg:sticky lg:top-24 space-y-8">
              {/* Chapter Index */}
              <div className="pb-6 border-b border-[#E5DFD3] dark:border-[#2C2A25]">
                <h3 className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-3">
                  محتويات الملف الموسوعي
                </h3>
                <nav className="space-y-1">
                  {CHAPTERS.map((ch) => {
                    const isActive = activeChapter === ch.id;
                    return (
                      <a
                        key={ch.id}
                        href={`#${ch.id}`}
                        onClick={() => setActiveChapter(ch.id)}
                        className={`flex items-center gap-3 py-1.5 text-sm transition-colors ${
                          isActive
                            ? 'text-[#1B3B6F] dark:text-[#7DA3E0] font-semibold'
                            : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
                        }`}
                      >
                        <span className="font-mono text-xs opacity-70 tabular-nums">{ch.num}</span>
                        <span>{ch.label}</span>
                      </a>
                    );
                  })}
                </nav>
              </div>

              {/* Personal Research Notes */}
              <div className="pb-6 border-b border-[#E5DFD3] dark:border-[#2C2A25]">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E]">
                    ملاحظاتك البحثية الشخصية
                  </h3>
                  {noteSavedNotice && (
                    <span className="text-[11px] text-[#14532D] dark:text-[#86EFAC]">تم الحفظ محلياً</span>
                  )}
                </div>
                <textarea
                  value={draftNote}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  rows={4}
                  placeholder="سجّل ملاحظاتك أو نقاطك المرجعية حول هذه الدولة ورئيسها…"
                  className="w-full p-3 text-sm bg-[#FFFFFF] dark:bg-[#1B1A17] border border-[#E5DFD3] dark:border-[#2C2A25] rounded-[4px] text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#78716C] leading-relaxed resize-y"
                />
              </div>

              {/* Grounded Sources Footnotes */}
              {dossier?.sources && dossier.sources.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-3">
                    المصادر والمراجع الموثقة ({dossier.sources.length})
                  </h3>
                  <ol className="space-y-2.5">
                    {dossier.sources.map((src, idx) => (
                      <li key={src.url} className="flex items-start gap-2.5 text-xs leading-relaxed">
                        <span className="font-mono text-[#78716C] tabular-nums shrink-0 mt-0.5">
                          [{idx + 1}]
                        </span>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1B3B6F] dark:text-[#7DA3E0] hover:underline break-words inline-flex items-start gap-1"
                        >
                          <span>{src.title || new URL(src.url).hostname}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
