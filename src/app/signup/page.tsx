import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { AuthForm } from "@/components/AuthForm";
import { turnstileSiteKey } from "@/lib/turnstile";

export const dynamic = "force-dynamic"; // reads the bot check key set in Railway
export const metadata = { title: "Create account" };

export default function Signup() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-gradient-to-b from-brand-50/60 to-surface px-4">
      <Link href="/"><Logo /></Link>
      <Suspense><AuthForm mode="signup" siteKey={turnstileSiteKey()} /></Suspense>
    </div>
  );
}
