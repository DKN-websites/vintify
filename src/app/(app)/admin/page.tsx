import { notFound } from "next/navigation";
import { pageUser } from "@/lib/auth";
import { mrrPence } from "@/lib/billing";
import { activePlan, isComp, isPaying, listUsers } from "@/lib/users";
import { usageRows } from "@/lib/allowance";
import { Figures, PageHeader } from "@/components/ui";
import { proOpen } from "@/lib/pro-sales";
import { launchItems } from "@/lib/launch";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { ProSalesSwitch } from "./ProSalesSwitch";
import { ResetButton } from "./ResetButton";
import { FreeAccessButton } from "./FreeAccessButton";

export const metadata = { title: "Admin" };

export default async function Admin() {
  const { user } = await pageUser();
  if (!user.is_admin) notFound();
  const users = listUsers();
  const paying = users.filter(isPaying);
  const free = users.filter((u) => !u.is_admin && isComp(u)).length;
  const pro = paying.filter((u) => u.plan === "pro").length;
  const date = (s: string | null) => (s ? new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–");

  return (
    <div className="space-y-8">
      <PageHeader title="Admin" subtitle="Accounts, subscriptions and revenue." />
      <Figures items={[
        { label: "Accounts", value: String(users.length) },
        { label: "Paying subscribers", value: String(paying.length), hint: free ? `+ ${free} with free access` : undefined },
        { label: "On Pro", value: String(pro) },
        { label: "Monthly revenue", value: `£${(mrrPence(users) / 100).toFixed(2)}` },
      ]} />
      <ProSalesSwitch open={proOpen()} />
      <section className="card p-5 sm:p-6">
        <h2 className="font-semibold text-ink">Before you take payments</h2>
        <p className="mt-1 text-sm text-zinc-600">Settings go in Railway, under Variables. Never share a key with anyone.</p>
        <ul className="mt-3 divide-y divide-zinc-100">
          {launchItems().map((i) => (
            <li key={i.label} className="flex items-start gap-3 py-3">
              {i.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-label="Done" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-label="To do" />}
              <span className="min-w-0"><span className="block text-sm font-medium text-ink">{i.label}</span>{!i.ok && <span className="block text-sm break-words text-zinc-600">{i.todo}</span>}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-zinc-100 text-left text-xs text-zinc-500">
            <tr><th className="px-5 py-3 font-medium">Email</th><th className="px-5 py-3 font-medium">Plan</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Used</th><th className="px-5 py-3 font-medium">Renews</th><th className="px-5 py-3 font-medium">Joined</th><th className="px-5 py-3 font-medium"></th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3 font-medium text-ink">{u.email}{u.is_admin ? <span className="badge ml-2 bg-ink text-white">owner</span> : null}</td>
                  <td className="px-5 py-3">{u.is_admin ? "Pro (free)" : isComp(u) ? "Pro (free)" : activePlan(u).name}</td>
                  <td className="px-5 py-3">{u.is_admin ? "–" : isComp(u) ? <span className="badge bg-violet-50 text-violet-700">free access</span> : <span className={`badge ${isPaying(u) ? "bg-brand-50 text-brand-700" : "bg-zinc-100 text-zinc-600"}`}>{u.plan_status ?? "free plan"}</span>}</td>
                  <td className="px-5 py-3">{usageRows(activePlan(u), u.id).map((r) => <span key={r.label} className="block whitespace-nowrap">{r.used} / {r.limit} {r.label} this {r.per}</span>)}</td>
                  <td className="px-5 py-3 text-zinc-500">{u.is_admin ? "–" : date(u.period_end)}</td>
                  <td className="px-5 py-3 text-zinc-500">{date(u.created_at)}</td>
                  <td className="px-5 py-3 text-right">{u.is_admin ? null : (
                    <span className="inline-flex flex-wrap justify-end gap-x-4 gap-y-1">
                      {!isPaying(u) && <FreeAccessButton id={u.id} email={u.email} free={isComp(u)} />}
                      <ResetButton id={u.id} email={u.email} />
                    </span>
                  )}</td>
                </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
