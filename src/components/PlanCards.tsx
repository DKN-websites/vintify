import { Check } from "lucide-react";
import { PLANS, gbp, type PlanId } from "@/lib/plans";

/** Base and Pro side by side. `action` renders each card's button (a link on the landing page, checkout in billing). */
export function PlanCards({ action, current }: { action: (plan: PlanId) => React.ReactNode; current?: PlanId | null }) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {(["base", "pro"] as const).map((id) => {
        const p = PLANS[id];
        const pro = id === "pro";
        return (
          <div key={id} className={`relative flex flex-col rounded-3xl p-7 ${pro ? "bg-[#0b1215] bg-[radial-gradient(30rem_18rem_at_100%_0%,rgb(16_185_129/0.28),transparent),radial-gradient(24rem_18rem_at_0%_100%,rgb(139_92_246/0.25),transparent)] text-white shadow-lift ring-2 ring-emerald-500/60" : "card"}`}>
            {pro && <span className="absolute -top-3 right-6 rounded-full bg-gradient-to-r from-emerald-500 to-violet-500 px-3 py-1 text-xs font-semibold text-white shadow-soft">Most popular</span>}
            <div className="flex items-center justify-between">
              <h3 className={`text-lg font-semibold ${pro ? "text-white" : "text-ink"}`}>{p.name}</h3>
              {current === id && <span className={`badge ${pro ? "bg-white/10 text-emerald-300" : "bg-brand-50 text-brand-700"}`}>Your plan</span>}
            </div>
            <div className="mt-4 flex items-baseline gap-1">
              <span className={`text-5xl font-semibold tracking-tight ${pro ? "text-white" : "text-ink"}`}>{gbp(p.pricePence)}</span>
              <span className={pro ? "text-white/60" : "text-zinc-500"}>/month</span>
            </div>
            <p className={`mt-2 text-sm ${pro ? "text-white/60" : "text-zinc-500"}`}>{pro ? "For full-time resellers and flippers." : "For side hustles and wardrobe clear-outs."}</p>
            <ul className="mt-6 flex-1 space-y-3 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check className={`mt-0.5 h-4 w-4 shrink-0 ${pro ? "text-emerald-400" : "text-brand-600"}`} />
                  <span className={pro ? "text-white/85" : "text-zinc-700"}>{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7">{action(id)}</div>
          </div>
        );
      })}
    </div>
  );
}
