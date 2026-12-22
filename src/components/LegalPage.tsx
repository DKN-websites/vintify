import Link from "next/link";
import { Logo } from "./Logo";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface">
      <header className="mx-auto max-w-3xl px-4 py-5 sm:px-6"><Link href="/"><Logo /></Link></header>
      <main className="mx-auto max-w-3xl px-4 pb-24 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-1 text-sm text-zinc-500">Last updated {updated}</p>
        <div className="mt-8 space-y-5 leading-relaxed text-zinc-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-zinc-900 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">{children}</div>
      </main>
    </div>
  );
}
