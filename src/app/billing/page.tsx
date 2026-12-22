import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { pageUser } from "@/lib/auth";
import { demoBilling, inCoolingOff, stripeConfigured } from "@/lib/billing";
import { usageRows } from "@/lib/allowance";
import { proOpen } from "@/lib/pro-sales";
import { Logo } from "@/components/Logo";
import BillingView from "./BillingView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plan and billing" };

export default async function Billing() {
  const { user, plan } = await pageUser();
  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50/50 to-surface">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/"><Logo /></Link>
        <Link href="/dashboard" className="btn-ghost btn-sm"><ArrowLeft className="h-4 w-4" /> Back to app</Link>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-24 sm:px-6">
        <BillingView
          email={user.email}
          admin={!!user.is_admin}
          current={plan.id}
          status={user.plan_status}
          periodEnd={user.period_end}
          cancelAt={user.cancel_at}
          canRefund={inCoolingOff(user)}
          usage={usageRows(plan, user.id)}
          hasCustomer={!!user.stripe_customer_id}
          proOpen={proOpen()}
          payments={stripeConfigured() ? "live" : demoBilling() ? "demo" : "off"}
        />
      </main>
    </div>
  );
}
