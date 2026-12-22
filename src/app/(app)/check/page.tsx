import Link from "next/link";
import { Suspense } from "react";
import { pageUser, runAs } from "@/lib/auth";
import { listChecks } from "@/lib/check";
import { proOpen } from "@/lib/pro-sales";
import { Notice } from "@/components/ui";
import { ProOnly } from "@/components/ProOnly";
import CheckView from "./CheckView";

export const metadata = { title: "Fakeometer and Worth it" };

const VERDICT = { worth_it: ["Worth it", "bg-brand-50 text-brand-700"], maybe: ["Maybe", "bg-amber-50 text-amber-800"], skip: ["Skip", "bg-red-50 text-red-700"], no_price: ["Max price", "bg-sky-50 text-sky-700"] } as const;

function Recent() {
  const checks = listChecks(12);
  if (!checks.length) return null;
  return (
    <section className="mt-8 space-y-3">
      <h2 className="text-lg font-semibold">Recent checks</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {checks.map((c) => {
          const [label, cls] = VERDICT[c.worth.verdict];
          return (
            <Link key={c.id} href={`/check/${c.id}`} className="card overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.photos[0] ? <img src={`/api/files/${c.photos[0]}`} alt="" className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] bg-zinc-100" />}
              <div className="p-3">
                <div className="truncate text-sm font-semibold text-ink">{c.title || c.check.item}</div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <span className={`badge ${cls}`}>{label}</span>
                  {c.check.authenticity.applies && <span className="badge bg-zinc-100 text-zinc-700">Fake risk {c.check.authenticity.fake_risk}</span>}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default async function CheckPage() {
  const { user, plan } = await pageUser();
  return (
    <>
      {plan.checks ? <>{!proOpen() && <Notice>AI is unavailable right now, so checks may not work. A check that fails doesn&apos;t use up your allowance.</Notice>}<Suspense><CheckView /></Suspense></>
        : <ProOnly title="Check for fakes with Pro" body="The Fakeometer looks at the photos of any listing, tells you how likely it is to be fake, and says whether it is worth the price." />}
      {runAs(user, () => Recent())}
    </>
  );
}
