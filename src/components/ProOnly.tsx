import Link from "next/link";
import { Check } from "lucide-react";
import { PRO, gbp } from "@/lib/plans";
import { proOpen } from "@/lib/pro-sales";

/** Shown to free accounts in place of something only Pro includes. */
export function ProOnly({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl bg-field p-6 text-white sm:p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 leading-relaxed">{body}</p>
      <ul className="mt-6 space-y-3 text-[0.95rem]">
        {PRO.features.map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ticket" />{f}</li>)}
      </ul>
      {proOpen() ? <>
        <Link href="/billing?plan=pro" className="btn-ticket mt-7 h-12 w-full px-6 text-base sm:w-auto">Get Pro for {gbp(PRO.pricePence)} a month</Link>
        <p className="mt-3 text-sm">Cancel any time.</p>
      </> : <p className="mt-7 rounded-xl bg-white/10 p-4">AI is unavailable right now, so new Pro sign-ups are paused. Pro is {gbp(PRO.pricePence)} a month when it&apos;s back.</p>}
      <p className="mt-4 text-sm">On Free, you can still <Link href="/profit" className="font-medium underline">track what you buy, sell and make</Link>.</p>
    </div>
  );
}
