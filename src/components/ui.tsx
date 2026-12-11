import type { LucideIcon } from "lucide-react";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-ink sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = "zinc" }: { label: string; value: string; hint?: string; icon: LucideIcon; tone?: "zinc" | "brand" | "sky" | "violet" | "amber" }) {
  const tones = {
    zinc: "from-slate-400 to-slate-500",
    brand: "from-emerald-400 to-teal-500",
    sky: "from-sky-400 to-blue-500",
    violet: "from-violet-400 to-fuchsia-500",
    amber: "from-amber-400 to-orange-500",
  };
  return (
    <div className="card relative overflow-hidden p-4 sm:p-5">
      <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${tones[tone]}`} />
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500 sm:text-sm">{label}</span>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-soft ${tones[tone]}`}><Icon className="h-4.5 w-4.5" /></span>
      </div>
      <div className="mt-3 truncate text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{value}</div>
      {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-soft"><Icon className="h-6 w-6" /></span>
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-zinc-500">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const STATUS_BADGE: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-700",
  ready: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  listed: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  live: "bg-brand-50 text-brand-700 ring-1 ring-brand-200",
  sold: "bg-violet-50 text-violet-700 ring-1 ring-violet-200",
  needs_delist: "bg-red-50 text-red-700 ring-1 ring-red-200",
  delisted: "bg-zinc-100 text-zinc-500",
};
