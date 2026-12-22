import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { PasswordResetForm } from "@/components/PasswordResetForm";
import { emailConfigured } from "@/lib/email";
import { contactEmail } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = { title: "Choose a new password" };

export default function Page() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-gradient-to-b from-brand-50/60 to-surface px-4">
      <Link href="/"><Logo /></Link>
      <Suspense><PasswordResetForm step="reset" canEmail={emailConfigured()} contact={contactEmail()} /></Suspense>
    </div>
  );
}
