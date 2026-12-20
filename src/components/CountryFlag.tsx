import * as FlagIcons from 'country-flag-icons/react/3x2';

interface CountryFlagProps {
  code: string;
  title: string;
  className?: string;
}

const FLAG_MAP = FlagIcons as Record<string, React.ComponentType<{ title?: string; className?: string }>>;

export function CountryFlag({ code, title, className = 'w-9 h-6' }: CountryFlagProps) {
  const upper = code.toUpperCase();
  const FlagComponent = FLAG_MAP[upper];

  if (FlagComponent) {
    return (
      <span
        className={`inline-flex items-center justify-center overflow-hidden rounded-[3px] border border-stone-900/10 dark:border-stone-100/15 shrink-0 ${className}`}
      >
        <FlagComponent title={title} className="w-full h-full object-cover block" />
      </span>
    );
  }

  return (
    <span
      title={title}
      aria-label={`علم ${title}`}
      className={`inline-flex items-center justify-center rounded-[3px] border border-stone-300 dark:border-stone-700 bg-[#1B3B6F] text-[#FBF9F5] font-mono text-[10px] font-medium tracking-wider shrink-0 ${className}`}
    >
      {upper}
    </span>
  );
}
