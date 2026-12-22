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
          <div key={id} className={`flex flex-col rounded-2xl p-6 sm:p-8 ${pro ? "bg-field text-white" : "border border-zinc-200 bg-surface"}`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-xl font-semibold ${pro ? "text-white" : "text-ink"}`}>{p.name}</h3>
              {current === id && <span className={`badge ${pro ? "bg-white/15 text-white" : "bg-brand-50 text-brand-700"}`}>Your plan</span>}
            </div>
            <div className="mt-4 flex items-baseline gap-1">
              <span className={`font-display text-6xl font-extrabold tracking-[-0.03em] ${pro ? "text-white" : "text-ink"}`}>{gbp(p.pricePence)}</span>
              <span className={pro ? "text-white/90" : "text-zinc-600"}>/month</span>
            </div>
            <p className={`mt-2 ${pro ? "text-white/90" : "text-zinc-600"}`}>{pro ? "For full-time resellers and flippers." : "For side hustles and wardrobe clear-outs."}</p>
            <ul className="mt-6 flex-1 space-y-3 text-[0.95rem]">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check className={`mt-0.5 h-4 w-4 shrink-0 ${pro ? "text-ticket" : "text-brand-600"}`} />
                  <span className={pro ? "text-white" : "text-zinc-700"}>{f}</span>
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
