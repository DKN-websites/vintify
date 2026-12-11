import { aiEnabled } from "@/lib/ai";
import { ebayEnabled } from "@/lib/pricing";
import { Sidebar } from "@/components/Sidebar";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <Sidebar ai={aiEnabled()} ebay={ebayEnabled()} />
      <main className="min-w-0 lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">{children}</div>
      </main>
    </div>
  );
}
