import { Bookmark, Trash2, ArrowLeft } from 'lucide-react';
import { COUNTRIES_BY_CODE, ATLAS_STATS } from '../data/countries.ts';
import type { CountryDossier, LiveLeaderSummary } from '../types.ts';
import { CountryFlag } from './CountryFlag.tsx';

interface SavedViewProps {
  bookmarkedCodes: string[];
  visitedCodes: string[];
  notesByCode: Record<string, string>;
  dossiersByCode: Record<string, CountryDossier>;
  liveLeaders: Record<string, LiveLeaderSummary>;
  onSelectCountry: (code: string) => void;
  onRemoveBookmark: (code: string) => void;
  onBrowseDirectory: () => void;
}

export function SavedView({
  bookmarkedCodes,
  visitedCodes,
  notesByCode,
  dossiersByCode,
  liveLeaders,
  onSelectCountry,
  onRemoveBookmark,
  onBrowseDirectory,
}: SavedViewProps) {
  const notedCodes = Object.entries(notesByCode)
    .filter(([, text]) => text.trim().length > 0)
    .map(([code]) => code);

  const progressPct = Math.round((visitedCodes.length / ATLAS_STATS.total) * 100);

  return (
    <div className="max-w-[1100px] mx-auto px-5 md:px-8 py-10 md:py-14">
      <div className="border-b border-[#E5DFD3] dark:border-[#2C2A25] pb-8 mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#8A6127] dark:text-[#D4A359] mb-2">
            المكتبة البحثية الشخصية
          </p>
          <h1 className="font-display text-3xl md:text-5xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-tight">
            المحفوظات والملاحظات والتقدم
          </h1>
        </div>

        <div className="min-w-[220px]">
          <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A8A29E] mb-2 tabular-nums">
            <span>الدول التي تمت مطالعتها</span>
            <span className="font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
              {visitedCodes.length} / {ATLAS_STATS.total} ({progressPct}%)
            </span>
          </div>
          <div className="h-1.5 bg-[#E5DFD3] dark:bg-[#2C2A25] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1B3B6F] dark:bg-[#7DA3E0] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bookmarks Section */}
      <section className="mb-14">
        <h2 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-5">
          الدول المحفوظة للمراجعة ({bookmarkedCodes.length})
        </h2>

        {bookmarkedCodes.length === 0 ? (
          <div className="py-12 px-6 border border-[#E5DFD3] dark:border-[#2C2A25] rounded-[4px] text-center bg-[#FFFFFF] dark:bg-[#1B1A17]">
            <Bookmark className="w-7 h-7 mx-auto text-[#78716C] stroke-[1.5] mb-3" aria-hidden="true" />
            <p className="text-base font-medium text-[#1C1917] dark:text-[#F5F2EB] mb-1">
              لا توجد دول محفوظة بعد
            </p>
            <p className="text-sm text-[#57534E] dark:text-[#A8A29E] mb-5">
              يمكنك حفظ أي دولة من داخل ملفها الموسوعي للرجوع إليها سريعاً.
            </p>
            <button
              type="button"
              onClick={onBrowseDirectory}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#1B3B6F] text-[#FBF9F5] rounded-[4px] cursor-pointer"
            >
              <span>تصفح الفهرس الشامل</span>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E5DFD3] dark:divide-[#2C2A25] border-y border-[#E5DFD3] dark:border-[#2C2A25]">
            {bookmarkedCodes.map((code) => {
              const country = COUNTRIES_BY_CODE[code];
              if (!country) return null;
              const leaderName =
                dossiersByCode[code]?.headOfState?.fullName || liveLeaders[code]?.headOfState;

              return (
                <div
                  key={code}
                  className="py-4 flex items-center justify-between gap-4 hover:bg-[#F2EEE6]/50 dark:hover:bg-[#1B1A17]/60 px-2 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectCountry(code)}
                    className="flex items-center gap-4 text-right flex-1 min-w-0 cursor-pointer"
                  >
                    <CountryFlag code={code} title={country.nameAr} className="w-10 h-6" />
                    <div className="min-w-0">
                      <p className="font-display text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] truncate">
                        {country.nameAr}
                      </p>
                      <p className="text-xs text-[#57534E] dark:text-[#A8A29E] truncate">
                        {country.systemLabelAr}
                        {leaderName ? ` · ${leaderName}` : ''}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(code)}
                    aria-label={`إزالة ${country.nameAr} من المحفوظات`}
                    className="p-2 text-[#78716C] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Personal Notes Section */}
      <section>
        <h2 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-5">
          الملاحظات البحثية المسجّلة ({notedCodes.length})
        </h2>

        {notedCodes.length === 0 ? (
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            لم تقم بكتابة أي ملاحظات بحثية بعد. ستجد خانة الملاحظات داخل الشريط الجانبي لكل دولة.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {notedCodes.map((code) => {
              const country = COUNTRIES_BY_CODE[code];
              if (!country) return null;
              return (
                <article
                  key={code}
                  className="p-5 border border-[#E5DFD3] dark:border-[#2C2A25] rounded-[4px] bg-[#FFFFFF] dark:bg-[#1B1A17] flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5 mb-3">
                      <CountryFlag code={code} title={country.nameAr} className="w-6 h-4" />
                      <h3 className="font-display text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                        {country.nameAr}
                      </h3>
                    </div>
                    <p className="text-sm text-[#292524] dark:text-[#E7E3DA] leading-relaxed whitespace-pre-line">
                      {notesByCode[code]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectCountry(code)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B3B6F] dark:text-[#7DA3E0] hover:underline self-start cursor-pointer"
                  >
                    <span>فتح الملف الكامل</span>
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
