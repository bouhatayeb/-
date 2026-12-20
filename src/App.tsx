import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Grid2x2,
  List,
  Moon,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { ATLAS_STATS, COUNTRIES, COUNTRIES_BY_CODE } from './data/countries.ts';
import {
  CONTINENT_SHORT_LABELS,
  SYSTEM_LABEL_SHORT,
  formatArea,
  formatPopulation,
  normalizeArabic,
} from './data/reference.ts';
import type {
  ContinentKey,
  CountryDossier,
  CountryEntry,
  GovernmentSystem,
  LiveLeaderSummary,
} from './types.ts';
import { Header, type ActiveTab } from './components/Header.tsx';
import { CountryFlag } from './components/CountryFlag.tsx';
import { CountryDossierView } from './components/CountryDossierView.tsx';
import { CompareView } from './components/CompareView.tsx';
import { SystemsGuideView } from './components/SystemsGuideView.tsx';
import { SavedView } from './components/SavedView.tsx';

type RegionFilter = 'all' | 'arab' | ContinentKey;
type SortKey = 'alpha' | 'population' | 'area';
type ViewMode = 'table' | 'grid';

const STORAGE_KEYS = {
  theme: 'atlas_theme_v1',
  bookmarks: 'atlas_bookmarks_v1',
  visited: 'atlas_visited_v1',
  notes: 'atlas_notes_v1',
  dossiers: 'atlas_dossiers_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.theme) === 'dark';
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('directory');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [compareSeed, setCompareSeed] = useState<{ a: string; b: string }>({ a: 'EG', b: 'FR' });

  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [systemFilter, setSystemFilter] = useState<GovernmentSystem | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('alpha');
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  const [liveLeaders, setLiveLeaders] = useState<Record<string, LiveLeaderSummary>>({});
  const [syncingLeaders, setSyncingLeaders] = useState(false);
  const [syncedCount, setSyncedCount] = useState(0);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);

  const [bookmarkedCodes, setBookmarkedCodes] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.bookmarks, [])
  );
  const [visitedCodes, setVisitedCodes] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.visited, [])
  );
  const [notesByCode, setNotesByCode] = useState<Record<string, string>>(() =>
    readStorage<Record<string, string>>(STORAGE_KEYS.notes, {})
  );
  const [dossiersByCode, setDossiersByCode] = useState<Record<string, CountryDossier>>(() =>
    readStorage<Record<string, CountryDossier>>(STORAGE_KEYS.dossiers, {})
  );

  const directoryRef = useRef<HTMLElement | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors
    }
  }, [darkMode]);

  // Persist local collections
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarkedCodes));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookmarkedCodes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.visited, JSON.stringify(visitedCodes));
    } catch {
      // Ignore storage quota errors
    }
  }, [visitedCodes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notesByCode));
    } catch {
      // Ignore storage quota errors
    }
  }, [notesByCode]);

  useEffect(() => {
    try {
      // Cap cached dossiers in localStorage to avoid quota overflow
      const entries = Object.entries(dossiersByCode);
      const trimmed = entries.length > 40 ? Object.fromEntries(entries.slice(-40)) : dossiersByCode;
      window.localStorage.setItem(STORAGE_KEYS.dossiers, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors
    }
  }, [dossiersByCode]);

  const fetchLiveLeaders = useCallback(async (force = false) => {
    setSyncingLeaders(true);
    try {
      const res = await fetch(force ? '/api/leaders?refresh=1' : '/api/leaders');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.leaders && typeof data.leaders === 'object') {
        setLiveLeaders(data.leaders as Record<string, LiveLeaderSummary>);
        setSyncedCount(Number(data.count) || Object.keys(data.leaders).length);
        setSyncedAt(typeof data.syncedAt === 'string' ? data.syncedAt : null);
      }
    } catch {
      // Leave registry cleanly intact if offline
    } finally {
      setSyncingLeaders(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveLeaders(false);
  }, [fetchLiveLeaders]);

  const handleOpenCountry = useCallback((country: CountryEntry | string) => {
    const code = typeof country === 'string' ? country : country.code;
    if (!COUNTRIES_BY_CODE[code]) return;
    setSelectedCode(code);
    setVisitedCodes((prev) => (prev.includes(code) ? prev : [...prev, code]));
  }, []);

  const handleRandomCountry = useCallback(() => {
    const random = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
    handleOpenCountry(random.code);
  }, [handleOpenCountry]);

  const handleSelectTab = useCallback((tab: ActiveTab) => {
    setSelectedCode(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleToggleBookmark = useCallback((code: string) => {
    setBookmarkedCodes((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  }, []);

  const handleSaveNote = useCallback((code: string, text: string) => {
    setNotesByCode((prev) => ({ ...prev, [code]: text }));
  }, []);

  const handleSaveDossier = useCallback((code: string, dossier: CountryDossier) => {
    setDossiersByCode((prev) => ({ ...prev, [code]: dossier }));
    if (dossier.headOfState?.fullName) {
      setLiveLeaders((prev) => ({
        ...prev,
        [code]: {
          ...prev[code],
          code,
          headOfState: dossier.headOfState.fullName,
          headOfStateTitle: dossier.headOfState.officialTitle,
          headOfStateStart: dossier.headOfState.inOfficeSince,
          headOfStateParty: dossier.headOfState.politicalParty,
          headOfGov:
            dossier.headOfGovernment?.isSeparateRole !== false
              ? dossier.headOfGovernment?.fullName
              : prev[code]?.headOfGov,
          source: 'search',
          updatedAt: new Date().toISOString(),
        },
      }));
    }
  }, []);

  const handleFilterBySystem = useCallback((system: GovernmentSystem) => {
    setSystemFilter(system);
    setRegionFilter('all');
    setSearchQuery('');
    setSelectedCode(null);
    setActiveTab('directory');
    window.setTimeout(() => {
      directoryRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }, []);

  const handleCompareWith = useCallback((code: string) => {
    setCompareSeed({ a: code, b: code === 'FR' ? 'US' : 'FR' });
    setSelectedCode(null);
    setActiveTab('compare');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const filteredCountries = useMemo(() => {
    const q = normalizeArabic(searchQuery);

    const list = COUNTRIES.filter((c) => {
      if (regionFilter === 'arab' && !c.isArab) return false;
      if (regionFilter !== 'all' && regionFilter !== 'arab' && c.continent !== regionFilter) {
        return false;
      }
      if (systemFilter !== 'all' && c.system !== systemFilter) return false;

      if (!q) return true;
      const leaderName =
        dossiersByCode[c.code]?.headOfState?.fullName || liveLeaders[c.code]?.headOfState || '';
      const govName =
        dossiersByCode[c.code]?.headOfGovernment?.fullName || liveLeaders[c.code]?.headOfGov || '';
      const haystack = normalizeArabic(
        `${c.nameAr} ${c.officialNameAr} ${c.nameEn} ${c.capitalAr} ${c.systemLabelAr} ${c.subregionAr} ${leaderName} ${govName} ${c.code}`
      );
      return haystack.includes(q);
    });

    if (sortBy === 'population') {
      return [...list].sort((a, b) => b.populationApprox - a.populationApprox);
    }
    if (sortBy === 'area') {
      return [...list].sort((a, b) => b.areaKm2 - a.areaKm2);
    }
    return [...list].sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar'));
  }, [regionFilter, systemFilter, searchQuery, sortBy, liveLeaders, dossiersByCode]);

  const regionTabs: Array<{ id: RegionFilter; label: string; count: number }> = [
    { id: 'all', label: 'الكل', count: ATLAS_STATS.total },
    { id: 'arab', label: 'الدول العربية', count: ATLAS_STATS.arabCountries },
    { id: 'africa', label: 'إفريقيا', count: ATLAS_STATS.byContinent.africa },
    { id: 'asia', label: 'آسيا', count: ATLAS_STATS.byContinent.asia },
    { id: 'europe', label: 'أوروبا', count: ATLAS_STATS.byContinent.europe },
    { id: 'north_america', label: 'أمريكا الشمالية', count: ATLAS_STATS.byContinent.north_america },
    { id: 'south_america', label: 'أمريكا الجنوبية', count: ATLAS_STATS.byContinent.south_america },
    { id: 'oceania', label: 'أوقيانوسيا', count: ATLAS_STATS.byContinent.oceania },
  ];

  const selectedCountry = selectedCode ? COUNTRIES_BY_CODE[selectedCode] : null;
  const formattedSyncTime = syncedAt
    ? new Date(syncedAt).toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' })
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] dark:bg-[#121210] text-[#1C1917] dark:text-[#F5F2EB] transition-colors">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onRandomCountry={handleRandomCountry}
        savedCount={bookmarkedCodes.length}
      />

      <main className="flex-1">
        {selectedCountry ? (
          <CountryDossierView
            country={selectedCountry}
            liveLeader={liveLeaders[selectedCountry.code]}
            cachedDossier={dossiersByCode[selectedCountry.code]}
            onSaveDossier={handleSaveDossier}
            isBookmarked={bookmarkedCodes.includes(selectedCountry.code)}
            onToggleBookmark={handleToggleBookmark}
            note={notesByCode[selectedCountry.code] || ''}
            onSaveNote={handleSaveNote}
            onBack={() => setSelectedCode(null)}
            onCompareWith={handleCompareWith}
          />
        ) : activeTab === 'compare' ? (
          <CompareView
            initialCodeA={compareSeed.a}
            initialCodeB={compareSeed.b}
            liveLeaders={liveLeaders}
            onSelectCountry={handleOpenCountry}
          />
        ) : activeTab === 'systems' ? (
          <SystemsGuideView
            onFilterBySystem={handleFilterBySystem}
            onSelectCountry={handleOpenCountry}
          />
        ) : activeTab === 'saved' ? (
          <SavedView
            bookmarkedCodes={bookmarkedCodes}
            visitedCodes={visitedCodes}
            notesByCode={notesByCode}
            dossiersByCode={dossiersByCode}
            liveLeaders={liveLeaders}
            onSelectCountry={handleOpenCountry}
            onRemoveBookmark={handleToggleBookmark}
            onBrowseDirectory={() => handleSelectTab('directory')}
          />
        ) : (
          <div className="max-w-[1320px] mx-auto px-5 md:px-8">
            {/* Editorial Marquee Hero (2-column split, items-stretch) */}
            <section className="py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch border-b border-[#E5DFD3] dark:border-[#2C2A25]">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-[#8A6127] dark:text-[#D4A359] mb-4">
                  الموسوعة الدبلوماسية والدستورية · الإصدار المرجعي الشامل
                </p>
                <h1 className="font-display text-4xl md:text-5xl lg:text-[3.6rem] font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-[1.15] text-balance mb-5">
                  كل دول العالم ورؤسائها في أطلس واحد موثّق
                </h1>
                <p className="text-base text-[#57534E] dark:text-[#A8A29E] leading-[1.85] max-w-xl mb-8">
                  مرجع عربي معمّق يضم جميع الدول الأعضاء في الأمم المتحدة البالغ عددها 193 دولة إلى جانب فلسطين والفاتيكان وتايوان وكوسوفو — مع تحقق مباشر من رؤساء الدول والحكومات الحاليين، وشرح الدساتير، والسير الذاتية الموثّقة بالمصادر.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => directoryRef.current?.scrollIntoView({ behavior: 'smooth' })}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-[#1B3B6F] hover:bg-[#142D56] dark:bg-[#2B5393] dark:hover:bg-[#3461AB] text-[#FBF9F5] rounded-[4px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>استعراض الفهرس الكامل</span>
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('compare')}
                    className="px-4 py-3 text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB] hover:text-[#1B3B6F] dark:hover:text-[#7DA3E0] underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    مقارنة دولتين دستورياً
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col">
                <div className="flex-1 min-h-[260px] lg:min-h-[360px] rounded-[4px] overflow-hidden border border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6] dark:bg-[#1B1A17]">
                  <img
                    src="/src/assets/images/hero_world_atlas_1797800135416.jpg"
                    alt="أطلس دبلوماسي مفتوح بجانب كرة فلكية نحاسية"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mt-2.5">
                  لوحة ١ — مرجع موحّد يربط الجغرافيا السياسية بنصوص الدساتير وسير القادة الحاليين.
                </p>
              </div>
            </section>

            {/* Full-Width 4-Column Operational Ribbon */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-7 border-b border-[#E5DFD3] dark:border-[#2C2A25]">
              <div>
                <p className="font-mono text-2xl md:text-3xl font-medium text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                  {ATLAS_STATS.unMembers}
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-1">
                  دولة عضو كامل في الأمم المتحدة
                </p>
              </div>
              <div>
                <p className="font-mono text-2xl md:text-3xl font-medium text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                  {ATLAS_STATS.total}
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-1">
                  إجمالي الدول والكيانات المفهرسة
                </p>
              </div>
              <div>
                <p className="font-mono text-2xl md:text-3xl font-medium text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                  {ATLAS_STATS.arabCountries}
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-1">
                  دولة عربية بتصنيف مستقل
                </p>
              </div>
              <div className="flex flex-col justify-between">
                <div>
                  <p className="font-mono text-2xl md:text-3xl font-medium text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                    {syncedCount > 0 ? syncedCount : visitedCodes.length}
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-1">
                    {syncedCount > 0
                      ? `قيادة محدثة مباشرة${formattedSyncTime ? ` · ${formattedSyncTime}` : ''}`
                      : `دولة تمت مطالعتها من أصل ${ATLAS_STATS.total}`}
                  </p>
                </div>
              </div>
            </section>

            {/* Editorial Secondary Feature Duo */}
            <section className="py-12 grid grid-cols-1 md:grid-cols-2 gap-8 border-b border-[#E5DFD3] dark:border-[#2C2A25]">
              <button
                type="button"
                onClick={() => handleSelectTab('systems')}
                className="group text-right flex flex-col cursor-pointer"
              >
                <div className="h-56 md:h-64 w-full rounded-[4px] overflow-hidden border border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6] dark:bg-[#1B1A17] mb-4">
                  <img
                    src="/src/assets/images/hall_of_state_1797800134989.jpg"
                    alt="قاعة برلمانية كلاسيكية"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <p className="text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">
                  الدليل الدستوري · 9 أنظمة حكم
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] group-hover:text-[#1B3B6F] dark:group-hover:text-[#7DA3E0] transition-colors mb-1.5">
                  دليل الأنظمة السياسية وتوزيع السلطات
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
                  فهم الفوارق الدقيقة بين الجمهورية الرئاسية والبرلمانية وشبه الرئاسية والملكية الدستورية والمطلقة والنظام المجلسي السويسري.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('compare')}
                className="group text-right flex flex-col cursor-pointer"
              >
                <div className="h-56 md:h-64 w-full rounded-[4px] overflow-hidden border border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6] dark:bg-[#1B1A17] mb-4">
                  <img
                    src="/src/assets/images/cartography_globe_1797800136666.jpg"
                    alt="كرة أرضية زرقاء ونحاسية على قاعدة حجرية"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <p className="text-xs text-[#8A6127] dark:text-[#D4A359] mb-1">
                  تحليل مقارن · دولتان جنباً إلى جنب
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] group-hover:text-[#1B3B6F] dark:group-hover:text-[#7DA3E0] transition-colors mb-1.5">
                  المختبر الدستوري للمقارنة بين الدول والقادة
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
                  قارن أي دولتين في العالم من حيث بنية السلطة التنفيذية، وصلاحيات الرئيس، ومسيرة القيادة، والعلاقات الثنائية والاقتصاد.
                </p>
              </button>
            </section>

            {/* Full 197-Country Directory */}
            <section id="directory" ref={directoryRef} className="py-12 scroll-mt-20">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-xs font-medium text-[#8A6127] dark:text-[#D4A359] mb-1.5">
                    الفهرس العالمي الكامل دون استثناء
                  </p>
                  <h2 className="font-display text-3xl md:text-4xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                    دليل جميع البلدان ورؤساء الدول ({filteredCountries.length})
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fetchLiveLeaders(true)}
                    disabled={syncingLeaders}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] hover:bg-[#F2EEE6] dark:hover:bg-[#1B1A17] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncingLeaders ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{syncingLeaders ? 'جارٍ المزامنة…' : 'تحديث قائمة القادة'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDarkMode((prev) => !prev)}
                    aria-label={darkMode ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] hover:bg-[#F2EEE6] dark:hover:bg-[#1B1A17] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {darkMode ? (
                      <>
                        <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>نهاري</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ليلي</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Search & Controls */}
              <div className="space-y-4 mb-8">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-6 relative">
                    <Search
                      className="w-4 h-4 text-[#78716C] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث باسم الدولة، العاصمة، اسم رئيس الدولة، أو الاسم الإنجليزي…"
                      className="w-full pr-10 pl-9 py-2.5 text-sm bg-[#FFFFFF] dark:bg-[#1B1A17] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#1C1917] dark:text-[#F5F2EB] placeholder:text-[#78716C]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="مسح البحث"
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="md:col-span-3">
                    <select
                      aria-label="تصفية حسب نظام الحكم"
                      value={systemFilter}
                      onChange={(e) => setSystemFilter(e.target.value as GovernmentSystem | 'all')}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] dark:bg-[#1B1A17] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#1C1917] dark:text-[#F5F2EB]"
                    >
                      <option value="all">كل أنظمة الحكم</option>
                      {(Object.keys(SYSTEM_LABEL_SHORT) as GovernmentSystem[]).map((sys) => (
                        <option key={sys} value={sys}>
                          {SYSTEM_LABEL_SHORT[sys]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3 flex gap-2">
                    <select
                      aria-label="ترتيب النتائج"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortKey)}
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-[#FFFFFF] dark:bg-[#1B1A17] border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] text-[#1C1917] dark:text-[#F5F2EB]"
                    >
                      <option value="alpha">ترتيب أبجدي (أ - ي)</option>
                      <option value="population">الأكثر سكاناً</option>
                      <option value="area">الأكبر مساحةً</option>
                    </select>

                    <div className="inline-flex border border-[#D6CEBE] dark:border-[#3A3730] rounded-[4px] overflow-hidden shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewMode('table')}
                        aria-label="عرض جدول"
                        className={`px-3 flex items-center justify-center transition-colors cursor-pointer ${
                          viewMode === 'table'
                            ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                            : 'bg-[#FFFFFF] dark:bg-[#1B1A17] text-[#57534E] dark:text-[#A8A29E] hover:bg-[#F2EEE6] dark:hover:bg-[#23211D]'
                        }`}
                      >
                        <List className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        aria-label="عرض بطاقات"
                        className={`px-3 flex items-center justify-center transition-colors cursor-pointer ${
                          viewMode === 'grid'
                            ? 'bg-[#1B3B6F] text-[#FBF9F5]'
                            : 'bg-[#FFFFFF] dark:bg-[#1B1A17] text-[#57534E] dark:text-[#A8A29E] hover:bg-[#F2EEE6] dark:hover:bg-[#23211D]'
                        }`}
                      >
                        <Grid2x2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Region filter bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {regionTabs.map((tab) => {
                    const isActive = regionFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRegionFilter(tab.id)}
                        className={`px-3.5 py-2 text-xs font-medium rounded-[4px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F5F2EB] dark:text-[#1C1917]'
                            : 'bg-[#F2EEE6] dark:bg-[#1B1A17] text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
                        }`}
                      >
                        {tab.label} ({tab.count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Empty state */}
              {filteredCountries.length === 0 ? (
                <div className="py-16 px-6 border border-[#E5DFD3] dark:border-[#2C2A25] rounded-[4px] text-center bg-[#FFFFFF] dark:bg-[#1B1A17]">
                  <p className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-2">
                    لم يتم العثور على دول مطابقة
                  </p>
                  <p className="text-sm text-[#57534E] dark:text-[#A8A29E] mb-5">
                    جرّب تعديل كلمة البحث أو إعادة ضبط مرشّحات القارة ونظام الحكم.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setRegionFilter('all');
                      setSystemFilter('all');
                    }}
                    className="px-4 py-2 text-sm font-medium bg-[#1B3B6F] text-[#FBF9F5] rounded-[4px] cursor-pointer"
                  >
                    عرض جميع الدول ({ATLAS_STATS.total})
                  </button>
                </div>
              ) : viewMode === 'table' ? (
                <div className="border-t border-[#1C1917]/20 dark:border-[#F5F2EB]/20 overflow-x-auto">
                  <table className="w-full text-right border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-[#E5DFD3] dark:border-[#2C2A25] text-xs font-semibold text-[#57534E] dark:text-[#A8A29E]">
                        <th className="py-3.5 pl-4 pr-2 font-semibold">الدولة</th>
                        <th className="py-3.5 px-4 font-semibold">رئيس الدولة</th>
                        <th className="py-3.5 px-4 font-semibold">نظام الحكم</th>
                        <th className="py-3.5 px-4 font-semibold">العاصمة</th>
                        <th className="py-3.5 px-4 font-semibold text-left">السكان</th>
                        <th className="py-3.5 pr-4 pl-2 font-semibold text-left">المساحة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD3]/80 dark:divide-[#2C2A25]">
                      {filteredCountries.map((country) => {
                        const verifiedLeader =
                          dossiersByCode[country.code]?.headOfState?.fullName ||
                          liveLeaders[country.code]?.headOfState;
                        const isSaved = bookmarkedCodes.includes(country.code);
                        const isVisited = visitedCodes.includes(country.code);

                        return (
                          <tr
                            key={country.code}
                            onClick={() => handleOpenCountry(country)}
                            className="group hover:bg-[#F2EEE6]/70 dark:hover:bg-[#1B1A17] transition-colors cursor-pointer"
                          >
                            <td className="py-3.5 pl-4 pr-2">
                              <div className="flex items-center gap-3.5">
                                <CountryFlag code={country.code} title={country.nameAr} className="w-8 h-5" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-display text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB] group-hover:text-[#1B3B6F] dark:group-hover:text-[#7DA3E0] transition-colors">
                                      {country.nameAr}
                                    </span>
                                    {isSaved && (
                                      <Bookmark
                                        className="w-3.5 h-3.5 text-[#8A6127] dark:text-[#D4A359] shrink-0"
                                        aria-label="محفوظة"
                                      />
                                    )}
                                  </div>
                                  <p className="text-xs text-[#78716C] dark:text-[#A8A29E] truncate">
                                    {CONTINENT_SHORT_LABELS[country.continent]}
                                    <span className="mx-1.5" aria-hidden="true">·</span>
                                    <span dir="ltr" className="font-mono text-[11px]">{country.nameEn}</span>
                                    {isVisited && (
                                      <>
                                        <span className="mx-1.5" aria-hidden="true">·</span>
                                        <span className="text-[#1B3B6F] dark:text-[#7DA3E0]">مُطالَعة</span>
                                      </>
                                    )}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                                {verifiedLeader || 'افتح الملف للتحقق الموثّق'}
                              </p>
                              <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">
                                {country.headOfStateTitleAr}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-sm text-[#57534E] dark:text-[#A8A29E]">
                              {country.systemLabelAr}
                            </td>
                            <td className="py-3.5 px-4 text-sm text-[#57534E] dark:text-[#A8A29E]">
                              {country.capitalAr}
                            </td>
                            <td className="py-3.5 px-4 text-sm text-[#1C1917] dark:text-[#E7E3DA] font-mono tabular-nums text-left whitespace-nowrap">
                              {formatPopulation(country.populationApprox)}
                            </td>
                            <td className="py-3.5 pr-4 pl-2 text-sm text-[#57534E] dark:text-[#A8A29E] font-mono tabular-nums text-left whitespace-nowrap">
                              {formatArea(country.areaKm2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredCountries.map((country) => {
                    const verifiedLeader =
                      dossiersByCode[country.code]?.headOfState?.fullName ||
                      liveLeaders[country.code]?.headOfState;

                    return (
                      <button
                        key={country.code}
                        type="button"
                        onClick={() => handleOpenCountry(country)}
                        className="text-right p-5 border border-[#E5DFD3] dark:border-[#2C2A25] rounded-[4px] bg-[#FFFFFF] dark:bg-[#1B1A17] hover:border-[#1B3B6F] dark:hover:border-[#7DA3E0] transition-colors flex flex-col justify-between gap-4 cursor-pointer"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <CountryFlag code={country.code} title={country.nameAr} className="w-10 h-6" />
                            <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                              {country.isoAlpha3}
                            </span>
                          </div>
                          <h3 className="font-display text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-snug">
                            {country.nameAr}
                          </h3>
                          <p className="text-xs text-[#78716C] dark:text-[#A8A29E] mt-0.5 mb-3">
                            {CONTINENT_SHORT_LABELS[country.continent]} · {country.capitalAr}
                          </p>
                          <div className="pt-3 border-t border-[#E5DFD3]/70 dark:border-[#2C2A25]">
                            <p className="text-[11px] text-[#8A6127] dark:text-[#D4A359] mb-0.5">
                              {country.headOfStateTitleAr}
                            </p>
                            <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                              {verifiedLeader || 'اضغط لفتح الملف الموثّق'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A8A29E] pt-2 border-t border-[#E5DFD3]/70 dark:border-[#2C2A25] tabular-nums">
                          <span className="truncate">{country.systemLabelAr}</span>
                          <span className="shrink-0 font-mono">{formatPopulation(country.populationApprox)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Quiet Archival Footer */}
      <footer className="mt-auto border-t border-[#E5DFD3] dark:border-[#2C2A25] bg-[#F2EEE6]/50 dark:bg-[#161512]">
        <div className="max-w-[1320px] mx-auto px-5 md:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <div>
            <p className="font-display text-base font-bold text-[#1C1917] dark:text-[#F5F2EB] mb-1">
              أطلس الدول والقيادة
            </p>
            <p>
              يغطي {ATLAS_STATS.unMembers} دولة عضو في الأمم المتحدة و{ATLAS_STATS.unObservers} دولة مراقب و{ATLAS_STATS.otherEntities} كياناً سياسياً · مراجعة مستمرة من المصادر المفتوحة والرسمية.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleSelectTab('directory')}
              className="hover:text-[#1C1917] dark:hover:text-[#F5F2EB] cursor-pointer"
            >
              الفهرس الشامل
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('systems')}
              className="hover:text-[#1C1917] dark:hover:text-[#F5F2EB] cursor-pointer"
            >
              الأنظمة السياسية
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('compare')}
              className="hover:text-[#1C1917] dark:hover:text-[#F5F2EB] cursor-pointer"
            >
              المقارنة الدستورية
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('saved')}
              className="hover:text-[#1C1917] dark:hover:text-[#F5F2EB] cursor-pointer"
            >
              المحفوظات
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
