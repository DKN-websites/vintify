import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-sm text-center">
        <span className="inline-block"><Logo /></span>
        <h1 className="mt-6 text-2xl font-semibold text-ink">We can&apos;t find that page</h1>
        <p className="mt-2 text-sm text-zinc-600">It may have been deleted, or the link might be wrong.</p>
        <Link href="/dashboard" className="btn-primary mt-6">Go to your dashboard</Link>
      </div>
    </main>
  );
}
