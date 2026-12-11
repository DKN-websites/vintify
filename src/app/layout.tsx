import type { Metadata } from "next";
import Link from "next/link";
import { aiEnabled } from "@/lib/ai";
import { ebayEnabled } from "@/lib/pricing";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vintify",
  description: "Price, photograph and list second-hand clothes across Vinted, eBay and Depop.",
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const ai = aiEnabled(), ebay = ebayEnabled();
  return (
    <html lang="en-GB">
      <body>
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
            <Link href="/" className="text-xl font-bold tracking-tight text-brand-700">vintify</Link>
            <nav className="flex gap-4 text-sm text-stone-600">
              <Link href="/" className="hover:text-stone-900">Inventory</Link>
              <Link href="/new" className="hover:text-stone-900">New item</Link>
            </nav>
            <div className="ml-auto flex gap-2 text-xs">
              <span className={`rounded-full px-2 py-1 ${ai ? "bg-brand-100 text-brand-700" : "bg-amber-100 text-amber-800"}`}>
                AI {ai ? "live" : "demo"}
              </span>
              <span className={`rounded-full px-2 py-1 ${ebay ? "bg-brand-100 text-brand-700" : "bg-amber-100 text-amber-800"}`}>
                eBay pricing {ebay ? "live" : "demo"}
              </span>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
