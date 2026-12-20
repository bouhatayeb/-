import { ArrowLeft } from 'lucide-react';
import { COUNTRIES } from '../data/countries.ts';
import { GOVERNMENT_SYSTEMS_GUIDE } from '../data/reference.ts';
import type { CountryEntry, GovernmentSystem } from '../types.ts';
import { CountryFlag } from './CountryFlag.tsx';

interface SystemsGuideViewProps {
  onFilterBySystem: (system: GovernmentSystem) => void;
  onSelectCountry: (country: CountryEntry) => void;
}

export function SystemsGuideView({ onFilterBySystem, onSelectCountry }: SystemsGuideViewProps) {
  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-10 md:py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border-b border-[#E5DFD3] dark:border-[#2C2A25] pb-10 mb-12">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-medium text-[#8A6127] dark:text-[#D4A359] mb-3">
            المرجع الدستوري المقارن · تصنيف أنظمة الحكم في العالم
          </p>
          <h1 className="font-display text-3xl md:text-5xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-tight text-balance mb-5">
            كيف تتوزع السيادة والسلطة بين رؤساء الدول والحكومات؟
          </h1>
          <p className="text-base text-[#57534E] dark:text-[#A8A29E] leading-[1.85] max-w-2xl">
            يختلف موقع «رئيس الدولة» جذرياً من بلد إلى آخر؛ فقد يكون هو الحاكم التنفيذي الأول كما في الجمهوريات الرئاسية، أو رمزاً دستورياً ضامناً لوحدة الأمة كما في الأنظمة البرلمانية، أو مرجعاً تاريخياً أو روحياً في الملكيات والأنظمة الخاصة. يشرح هذا الدليل الأنماط الدستورية التسعة التي تنضوي تحتها جميع دول العالم.
          </p>
        </div>
        <div className="lg:col-span-5">
          <div className="h-64 lg:h-full rounded-[4px] overflow-hidden border border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6] dark:bg-[#1B1A17]">
            <img
              src="/src/assets/images/constitutional_archive_1797800135698.jpg"
              alt="مجلدات الدساتير والقانون المقارن"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="divide-y divide-[#E5DFD3] dark:divide-[#2C2A25]">
        {GOVERNMENT_SYSTEMS_GUIDE.map((guide, idx) => {
          const matching = COUNTRIES.filter((c) => c.system === guide.key);
          const sampleCountries = matching.slice(0, 6);
          const chapterNum = String(idx + 1).padStart(2, '0');

          return (
            <article key={guide.key} className="py-10 first:pt-2 grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-4">
                <p className="font-mono text-xs text-[#8A6127] dark:text-[#D4A359] tabular-nums mb-2">
                  {chapterNum} · <span className="font-sans">{matching.length} دولة مصنفة</span>
                </p>
                <h2 className="font-display text-2xl md:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-2">
                  {guide.titleAr}
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed mb-5">
                  {guide.subtitleAr}
                </p>
                <button
                  type="button"
                  onClick={() => onFilterBySystem(guide.key)}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#1B3B6F] dark:text-[#7DA3E0] hover:underline cursor-pointer"
                >
                  <span>عرض جميع الدول ({matching.length})</span>
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="lg:col-span-8 space-y-6">
                <p className="text-base text-[#1C1917] dark:text-[#E7E3DA] leading-[1.85] max-w-[68ch]">
                  {guide.descriptionAr}
                </p>

                <dl className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#E5DFD3] dark:border-[#2C2A25]">
                  <div>
                    <dt className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-1.5">
                      دور رئيس الدولة
                    </dt>
                    <dd className="text-sm text-[#1C1917] dark:text-[#E7E3DA] leading-relaxed">
                      {guide.headOfStateRoleAr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-1.5">
                      دور رئيس الحكومة
                    </dt>
                    <dd className="text-sm text-[#1C1917] dark:text-[#E7E3DA] leading-relaxed">
                      {guide.headOfGovRoleAr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] mb-1.5">
                      آليات الرقابة والمساءلة
                    </dt>
                    <dd className="text-sm text-[#1C1917] dark:text-[#E7E3DA] leading-relaxed">
                      {guide.accountabilityMechanismAr}
                    </dd>
                  </div>
                </dl>

                {sampleCountries.length > 0 && (
                  <div className="pt-2">
                    <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mb-3">
                      نماذج بارزة من هذا النظام:
                    </p>
                    <div className="flex flex-wrap gap-x-5 gap-y-2.5">
                      {sampleCountries.map((country) => (
                        <button
                          key={country.code}
                          type="button"
                          onClick={() => onSelectCountry(country)}
                          className="inline-flex items-center gap-2 text-sm text-[#1C1917] dark:text-[#F5F2EB] hover:text-[#1B3B6F] dark:hover:text-[#7DA3E0] transition-colors cursor-pointer"
                        >
                          <CountryFlag code={country.code} title={country.nameAr} className="w-5 h-3.5" />
                          <span>{country.nameAr}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
