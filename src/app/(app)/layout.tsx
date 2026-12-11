import { aiEnabled } from "@/lib/ai";
import { ebayEnabled } from "@/lib/pricing";
import { pageUser } from "@/lib/auth";
import { itemsUsedThisMonth } from "@/lib/users";
import { Sidebar } from "@/components/Sidebar";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, plan } = await pageUser();
  const account = {
    email: user.email, plan: user.is_admin ? "Owner (Pro)" : plan!.name, planId: user.is_admin ? "owner" : plan!.id,
    used: itemsUsedThisMonth(user.id), limit: plan!.itemsPerMonth, admin: !!user.is_admin,
  };
  return (
    <div className="min-h-screen">
      <Sidebar ai={aiEnabled()} ebay={ebayEnabled()} account={account} />
      <main className="min-w-0 pb-24 lg:pl-64 lg:pb-0">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">{children}</div>
      </main>
    </div>
  );
}
