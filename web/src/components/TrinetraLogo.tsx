interface TrinetraLogoProps {
  compact?: boolean;
}

export function TrinetraLogo({ compact = false }: TrinetraLogoProps) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div className="h-10 w-10 rounded-xl bg-navy-800 border border-slate-700/80 flex items-center justify-center shadow-inner">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-azure-400"
        >
          {/* Trident + third-eye shield emblem */}
          <path
            d="M12 2.5L19 5.5V11.2C19 15.8 16 19.8 12 21.5C8 19.8 5 15.8 5 11.2V5.5L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M8.2 11.5C9.4 9.9 10.6 9.2 12 9.2C13.4 9.2 14.6 9.9 15.8 11.5C14.6 13.1 13.4 13.8 12 13.8C10.6 13.8 9.4 13.1 8.2 11.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="12" cy="11.5" r="1.4" fill="currentColor" />
          <path d="M12 6.2V8.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <span className="block text-base font-semibold tracking-[0.14em] text-white">
            TRINETRA
          </span>
          <span className="block text-[11px] font-medium tracking-wide text-slate-400">
            shiva is watching you
          </span>
        </div>
      )}
    </div>
  );
}
