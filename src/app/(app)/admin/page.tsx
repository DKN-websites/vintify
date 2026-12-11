import { notFound } from "next/navigation";
import { Coins, Crown, Users, UserCheck } from "lucide-react";
import { pageUser } from "@/lib/auth";
import { mrrPence } from "@/lib/billing";
import { activePlan, itemsUsedThisMonth, listUsers } from "@/lib/users";
import { PageHeader, StatCard } from "@/components/ui";
import { ResetButton } from "./ResetButton";

export const metadata = { title: "Admin" };

export default async function Admin() {
  const { user } = await pageUser();
  if (!user.is_admin) notFound();
  const users = listUsers();
  const paying = users.filter((u) => !u.is_admin && activePlan(u));
  const pro = paying.filter((u) => u.plan === "pro").length;
  const date = (s: string | null) => (s ? new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–");

  return (
    <div className="space-y-8">
      <PageHeader title="Admin" subtitle="Accounts, subscriptions and revenue." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Users} label="Accounts" value={String(users.length)} />
        <StatCard icon={UserCheck} label="Paying subscribers" value={String(paying.length)} />
        <StatCard icon={Crown} label="On Pro" value={String(pro)} />
        <StatCard icon={Coins} label="Monthly revenue" value={`£${(mrrPence(users) / 100).toFixed(2)}`} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-zinc-100 text-left text-xs text-zinc-500">
            <tr><th className="px-5 py-3 font-medium">Email</th><th className="px-5 py-3 font-medium">Plan</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Items this month</th><th className="px-5 py-3 font-medium">Renews</th><th className="px-5 py-3 font-medium">Joined</th><th className="px-5 py-3 font-medium"></th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {users.map((u) => {
              const plan = activePlan(u);
              return (
                <tr key={u.id}>
                  <td className="px-5 py-3 font-medium text-ink">{u.email}{u.is_admin ? <span className="badge ml-2 bg-ink text-white">owner</span> : null}</td>
                  <td className="px-5 py-3">{u.is_admin ? "Pro (free)" : u.plan ? (u.plan === "pro" ? "Pro" : "Base") : "–"}</td>
                  <td className="px-5 py-3">{u.is_admin ? "–" : <span className={`badge ${plan ? "bg-brand-50 text-brand-700" : "bg-zinc-100 text-zinc-600"}`}>{u.plan_status ?? "no plan"}</span>}</td>
                  <td className="px-5 py-3">{itemsUsedThisMonth(u.id)}{plan ? ` / ${plan.itemsPerMonth}` : ""}</td>
                  <td className="px-5 py-3 text-zinc-500">{u.is_admin ? "–" : date(u.period_end)}</td>
                  <td className="px-5 py-3 text-zinc-500">{date(u.created_at)}</td>
                  <td className="px-5 py-3 text-right">{u.is_admin ? null : <ResetButton id={u.id} email={u.email} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
