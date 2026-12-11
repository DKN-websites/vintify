"use client";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function ThemeToggle({ className = "", label = false }: { className?: string; label?: boolean }) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const flip = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("vintify-theme", next ? "dark" : "light"); } catch {}
    setDark(next);
  };
  const Icon = dark ? Sun : Moon;
  const text = dark ? "Light mode" : "Dark mode";
  return (
    <button type="button" onClick={flip} aria-label={text} title={text}
      className={`inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-surface text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 ${label ? "h-9 px-3 text-sm font-medium" : "h-10 w-10 justify-center"} ${className}`}>
      <Icon className="h-4.5 w-4.5" />
      {label && <span suppressHydrationWarning>{dark === null ? "Theme" : text}</span>}
    </button>
  );
}
