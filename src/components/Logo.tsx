/** Vintify mark: a V-neck tee (the V) with a sparkle for the AI touch-ups. */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`${className} shrink-0 drop-shadow-sm`} aria-hidden="true">
      <defs>
        <linearGradient id="vfy-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset=".55" stopColor="#059669" />
          <stop offset="1" stopColor="#065f46" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#vfy-g)" />
      <path d="M9.6 8 H12.9 L16 12.9 L19.1 8 H22.4 L27 11.2 L25 15 L22.5 13.8 V23.6 Q22.5 25.2 20.9 25.2 H11.1 Q9.5 25.2 9.5 23.6 V13.8 L7 15 L5 11.2 Z" fill="#fff" stroke="#fff" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M26 3.2 L26.7 5.3 L28.8 6 L26.7 6.7 L26 8.8 L25.3 6.7 L23.2 6 L25.3 5.3 Z" fill="#d1fae5" />
    </svg>
  );
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className={`text-[1.2rem] font-bold tracking-[-0.03em] ${dark ? "text-white" : "text-ink"}`}>
        vint<span className={dark ? "text-brand-300" : "text-brand-600"}>ify</span>
      </span>
    </span>
  );
}
