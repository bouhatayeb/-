import { Shuffle } from 'lucide-react';

export type ActiveTab = 'directory' | 'compare' | 'systems' | 'saved';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onRandomCountry: () => void;
  savedCount: number;
}

export function Header({ activeTab, onSelectTab, onRandomCountry, savedCount }: HeaderProps) {
  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'directory', label: 'الفهرس الشامل' },
    { id: 'compare', label: 'المقارنة الدستورية' },
    { id: 'systems', label: 'الأنظمة السياسية' },
    { id: 'saved', label: savedCount > 0 ? `المحفوظات (${savedCount})` : 'المحفوظات' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DFD3] dark:border-[#2C2A25] bg-[#FBF9F5]/95 dark:bg-[#121210]/95 backdrop-blur-sm">
      <div className="max-w-[1320px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('directory')}
          className="font-display text-2xl font-bold tracking-tight text-[#1C1917] dark:text-[#F5F2EB] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#1B3B6F] dark:hover:text-[#7DA3E0] transition-colors"
        >
          أطلس الدول والقيادة
        </button>

        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E] dark:text-[#A8A29E]"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'text-[#1B3B6F] dark:text-[#7DA3E0] font-semibold'
                    : 'hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#1B3B6F] dark:bg-[#7DA3E0]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onRandomCountry}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs md:text-sm font-medium bg-[#1B3B6F] hover:bg-[#142D56] dark:bg-[#2B5393] dark:hover:bg-[#3461AB] text-[#FBF9F5] rounded-[4px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>استكشاف عشوائي</span>
        </button>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="التنقل السريع"
        className="md:hidden border-t border-[#E5DFD3] dark:border-[#2C2A25] px-4 flex items-center justify-between gap-2 overflow-x-auto"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-2.5 px-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                isActive
                  ? 'border-[#1B3B6F] text-[#1B3B6F] dark:border-[#7DA3E0] dark:text-[#7DA3E0]'
                  : 'border-transparent text-[#57534E] dark:text-[#A8A29E]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
