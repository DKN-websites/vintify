import { useId } from "react";

/** Vintify mark: a bold V on an emerald tile. */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  // Unique per instance: a gradient defined inside a hidden SVG (e.g. the desktop sidebar on a phone) doesn't paint for others.
  const gid = `vfy-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" className={`${className} shrink-0 drop-shadow-sm`} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset=".55" stopColor="#059669" />
          <stop offset="1" stopColor="#065f46" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gid})`} />
      <path d="M6.2 8.3 Q5.8 7.3 6.9 7.3 H11.2 Q12 7.3 12.3 8.1 L16.4 19.4 L20.4 8.1 Q20.7 7.3 21.5 7.3 H25.1 Q26.2 7.3 25.8 8.3 L19.2 24.2 Q18.8 25.1 17.8 25.1 H14.6 Q13.6 25.1 13.2 24.2 Z" fill="#fff" />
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
