import { useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Scale } from 'lucide-react';
import { COUNTRIES, COUNTRIES_BY_CODE } from '../data/countries.ts';
import { CONTINENT_SHORT_LABELS, formatArea, formatPopulation } from '../data/reference.ts';
import type { LiveLeaderSummary, SystemComparisonResult } from '../types.ts';
import { CountryFlag } from './CountryFlag.tsx';

interface CompareViewProps {
  initialCodeA?: string;
  initialCodeB?: string;
  liveLeaders: Record<string, LiveLeaderSummary>;
  onSelectCountry: (code: string) => void;
}

export function CompareView({
  initialCodeA = 'EG',
  initialCodeB = 'FR',
  liveLeaders,
  onSelectCountry,
}: CompareViewProps) {
  const [codeA, setCodeA] = useState(initialCodeA);
  const [codeB, setCodeB] = useState(initialCodeB === initialCodeA ? 'JP' : initialCodeB);
  const [result, setResult] = useState<SystemComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedCountries = useMemo(
    () => [...COUNTRIES].sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar')),
    []
  );

  const countryA = COUNTRIES_BY_CODE[codeA] ?? COUNTRIES[0];
  const countryB = COUNTRIES_BY_CODE[codeB] ?? COUNTRIES[1];
  const leaderA = liveLeaders[countryA.code];
  const leaderB = liveLeaders[countryB.code];

  const handleRunDeepCompare = async () => {
    if (countryA.code === countryB.code) {
      setError('يرجى اختيار دولتين مختلفتين للمقارنة.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codeA: countryA.code,
          nameArA: countryA.nameAr,
          nameEnA: countryA.nameEn,
          codeB: countryB.code,
          nameArB: countryB.nameAr,
          nameEnB: countryB.nameEn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'تعذّر إتمام المقارنة المعمقة.');
      }
      setResult(data as SystemComparisonResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  const staticRows: Array<{ label: string; valA: string; valB: string }> = [
    { label: 'الاسم الرسمي', valA: countryA.officialNameAr, valB: countryB.officialNameAr },
    { label: 'القارة والإقليم', valA: `${CONTINENT_SHORT_LABELS[countryA.continent]} · ${countryA.subregionAr}`, valB: `${CONTINENT_SHORT_LABELS[countryB.continent]} · ${countryB.subregionAr}` },
    { label: 'العاصمة', valA: countryA.capitalAr, valB: countryB.capitalAr },
    { label: 'نظام الحكم', valA: countryA.systemLabelAr, valB: countryB.systemLabelAr },
    { label: 'لقب رئيس الدولة', valA: countryA.headOfStateTitleAr, valB: countryB.headOfStateTitleAr },
    { label: 'رئيس الدولة (المسجل)', valA: leaderA?.headOfState || 'يُسترجع عند التحليل العميق', valB: leaderB?.headOfState || 'يُسترجع عند التحليل العميق' },
    { label: 'لقب رئيس الحكومة', valA: countryA.headOfGovTitleAr, valB: countryB.headOfGovTitleAr },
    { label: 'عدد السكان التقريبي', valA: formatPopulation(countryA.populationApprox), valB: formatPopulation(countryB.populationApprox) },
    { label: 'المساحة الإجمالية', valA: formatArea(countryA.areaKm2), valB: formatArea(countryB.areaKm2) },
    { label: 'العملة الرسمية', valA: `${countryA.currencyAr} (${countryA.currencyCode})`, valB: `${countryB.currencyAr} (${countryB.currencyCode})` },
    { label: 'اللغات الرسمية', valA: countryA.languagesAr, valB: countryB.languagesAr },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-10 md:py-14">
      <div className="border-b border-[#E5DFD3] dark:border-[#2C2A25] pb-8 mb-10">
        <p className="text-xs font-medium text-[#8A6127] dark:text-[#D4A359] mb-2">
          المختبر الدستوري المقارن
        </p>
        <h1 className="font-display text-3xl md:text-5xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-tight text-balance mb-3">
          مقارنة أنظمة الحكم ورؤساء الدول
        </h1>
        <p className="text-base text-[#57534E] dark:text-[#A8A29E] max-w-2xl leading-relaxed">
          اختر أي دولتين من دول العالم البالغ عددها 197 دولة لمقارنة البنية الدستورية وتقاسم الصلاحيات والسير القيادية والعلاقات الثنائية بدقة موثقة.
        </p>
      </div>

      {/* Country Selectors */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end mb-10">
        <div className="md:col-span-5">
          <label htmlFor="compare-a" className="block text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-2">
            الدولة الأولى
          </label>
          <select
            id="compare-a"
            value={codeA}
            onChange={(e) => {
              setCodeA(e.target.value);
              setResult(null);
            }}
            className="w-full px-4 py-3 text-sm bg-[#FFFFFF] dark:bg-[#1B1A17] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#1C1917] dark:text-[#F5F2EB]"
          >
            {sortedCountries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.nameAr} — {c.systemLabelAr}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex justify-center">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-[4px] border border-[#E5DFD3] dark:border-[#2C2A25] text-[#8A6127] dark:text-[#D4A359]">
            <Scale className="w-4 h-4" aria-hidden="true" />
          </span>
        </div>

        <div className="md:col-span-5">
          <label htmlFor="compare-b" className="block text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-2">
            الدولة الثانية
          </label>
          <select
            id="compare-b"
            value={codeB}
            onChange={(e) => {
              setCodeB(e.target.value);
              setResult(null);
            }}
            className="w-full px-4 py-3 text-sm bg-[#FFFFFF] dark:bg-[#1B1A17] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#1C1917] dark:text-[#F5F2EB]"
          >
            {sortedCountries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.nameAr} — {c.systemLabelAr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Structural Side-by-Side Table */}
      <div className="border border-[#E5DFD3] dark:border-[#2C2A25] rounded-[4px] bg-[#FFFFFF] dark:bg-[#1B1A17] overflow-hidden mb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6]/60 dark:bg-[#23211D]">
          <div className="hidden md:flex md:col-span-3 items-center px-5 py-4 text-xs font-semibold text-[#57534E] dark:text-[#A8A29E]">
            معيار المقارنة
          </div>
          <button
            type="button"
            onClick={() => onSelectCountry(countryA.code)}
            className="md:col-span-4 px-5 py-4 flex items-center gap-3 text-right hover:bg-[#E5DFD3]/40 dark:hover:bg-[#2C2A25]/60 transition-colors cursor-pointer"
          >
            <CountryFlag code={countryA.code} title={countryA.nameAr} className="w-8 h-5" />
            <span className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">{countryA.nameAr}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectCountry(countryB.code)}
            className="md:col-span-5 px-5 py-4 flex items-center gap-3 text-right border-t md:border-t-0 md:border-r border-[#E5DFD3] dark:border-[#2C2A25] hover:bg-[#E5DFD3]/40 dark:hover:bg-[#2C2A25]/60 transition-colors cursor-pointer"
          >
            <CountryFlag code={countryB.code} title={countryB.nameAr} className="w-8 h-5" />
            <span className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">{countryB.nameAr}</span>
          </button>
        </div>

        <div className="divide-y divide-[#E5DFD3]/70 dark:divide-[#2C2A25]">
          {staticRows.map((row) => (
            <div key={row.label} className="grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-3 px-5 py-3.5 text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] bg-[#FBF9F5]/60 dark:bg-[#171613]">
                {row.label}
              </div>
              <div className="md:col-span-4 px-5 py-3.5 text-sm text-[#1C1917] dark:text-[#E7E3DA] tabular-nums">
                {row.valA}
              </div>
              <div className="md:col-span-5 px-5 py-3.5 text-sm text-[#1C1917] dark:text-[#E7E3DA] md:border-r border-[#E5DFD3]/70 dark:border-[#2C2A25] tabular-nums">
                {row.valB}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Deep Analysis Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
          هل تريد تحليلاً دستورياً مقارناً معمقاً يشمل الرئيسين الحاليين والعلاقات الثنائية؟
        </p>
        <button
          type="button"
          onClick={handleRunDeepCompare}
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#1B3B6F] hover:bg-[#142D56] dark:bg-[#2B5393] dark:hover:bg-[#3461AB] text-[#FBF9F5] rounded-[4px] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{loading ? 'جارٍ إعداد المقارنة الموثقة…' : 'إجراء مقارنة دستورية معمّقة'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 mb-8 rounded-[4px] border border-[#B45309]/40 bg-[#FEF3C7]/40 dark:bg-[#451A03]/25 text-sm text-[#92400E] dark:text-[#FCD34D]">
          {error}
        </div>
      )}

      {result && (
        <article className="space-y-10 pt-8 border-t border-[#1C1917]/20 dark:border-[#F5F2EB]/20">
          <section>
            <h2 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-3">
              مقارنة بنية السلطة التنفيذية
            </h2>
            <p className="text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.9] max-w-[72ch]">
              {result.executiveComparison}
            </p>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 py-6 border-y border-[#E5DFD3] dark:border-[#2C2A25]">
            <div>
              <p className="text-xs font-semibold text-[#8A6127] dark:text-[#D4A359] mb-1.5">
                قيادة {result.countryA}
              </p>
              <p className="text-base font-medium text-[#1C1917] dark:text-[#F5F2EB] leading-relaxed">
                {result.leadersSummary.leaderA}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#8A6127] dark:text-[#D4A359] mb-1.5">
                قيادة {result.countryB}
              </p>
              <p className="text-base font-medium text-[#1C1917] dark:text-[#F5F2EB] leading-relaxed">
                {result.leadersSummary.leaderB}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-1.5">
                مقارنة الولاية وآلية الوصول للحكم
              </p>
              <p className="text-sm text-[#292524] dark:text-[#E7E3DA] leading-relaxed">
                {result.leadersSummary.tenureComparison}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-1.5">
                أسلوب القيادة والأولويات
              </p>
              <p className="text-sm text-[#292524] dark:text-[#E7E3DA] leading-relaxed">
                {result.leadersSummary.leadershipStyleComparison}
              </p>
            </div>
          </section>

          <section>
            <h2 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-4">
              أبرز الفوارق الدستورية الجوهرية
            </h2>
            <ol className="space-y-3">
              {result.constitutionalDifferences.map((diff, i) => (
                <li key={i} className="flex items-start gap-3 text-base text-[#292524] dark:text-[#E7E3DA] leading-relaxed">
                  <span className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] mt-1 tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span>{diff}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-2">
                توازن السلطات والرقابة
              </h3>
              <p className="text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.85]">
                {result.powerBalanceComparison}
              </p>
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-2">
                المقارنة الاقتصادية والديموغرافية
              </h3>
              <p className="text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.85]">
                {result.economicAndDemographicComparison}
              </p>
            </div>
          </section>

          <section>
            <h3 className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-2">
              العلاقات الثنائية بين الدولتين
            </h3>
            <p className="text-sm md:text-base text-[#292524] dark:text-[#E7E3DA] leading-[1.85] max-w-[72ch]">
              {result.bilateralRelations}
            </p>
          </section>

          {result.sources && result.sources.length > 0 && (
            <section className="pt-5 border-t border-[#E5DFD3] dark:border-[#2C2A25]">
              <p className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-3">
                المصادر الموثقة:
              </p>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {result.sources.map((src, i) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#1B3B6F] dark:text-[#7DA3E0] hover:underline"
                  >
                    <span>{src.title || `مصدر ${i + 1}`}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </section>
          )}
        </article>
      )}
    </div>
  );
}
