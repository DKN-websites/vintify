import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { pageUser, runAs } from "@/lib/auth";
import { getCheck } from "@/lib/check";
import { CheckReport } from "@/components/CheckReport";
import { DeleteCheckButton } from "./DeleteCheckButton";

export const metadata = { title: "Fakeometer report" };

const SITE = { vinted: "Vinted", depop: "Depop", ebay: "eBay", other: "the listing" } as const;
const money = (n: number) => `£${n.toFixed(2).replace(/\.00$/, "")}`;

function ReportInner({ id }: { id: string }) {
  const c = getCheck(id);
  if (!c) notFound();
  const when = new Date(c.created_at.replace(" ", "T") + "Z").toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/check" className="btn-ghost btn-sm"><ArrowLeft className="h-4 w-4" /> New check</Link>
        <div className="flex items-center gap-2 text-xs text-zinc-500">Checked {when}<DeleteCheckButton id={c.id} /></div>
      </div>

      {/* What the listing showed */}
      <section className="card overflow-hidden">
        {c.photos.length > 0 && (
          <div className="flex snap-x gap-2 overflow-x-auto bg-zinc-100 p-2">
            {c.photos.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p} src={`/api/files/${p}`} alt="" className="h-48 w-auto shrink-0 snap-start rounded-xl object-cover sm:h-60" />
            ))}
          </div>
        )}
        <div className="space-y-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-500">From {SITE[c.source] ?? "the listing"}</div>
              <h1 className="mt-0.5 text-xl font-semibold text-ink">{c.title || c.check.item}</h1>
              {c.price != null && <div className="mt-1 text-sm text-zinc-600"><b className="text-ink">{money(c.price)}</b>{c.postage ? ` + ${money(c.postage)} postage` : ""}</div>}
            </div>
            {c.url && <a href={c.url} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">Open on {SITE[c.source] ?? "site"} <ExternalLink className="h-3.5 w-3.5" /></a>}
          </div>
          {c.details && <p className="rounded-xl bg-zinc-50 p-3 text-xs whitespace-pre-line text-zinc-600">{c.details}</p>}
          {c.description && (
            <details className="group text-sm text-zinc-700">
              <summary className="cursor-pointer text-xs font-semibold text-zinc-500">Seller&apos;s description</summary>
              <p className="mt-2 whitespace-pre-line">{c.description}</p>
            </details>
          )}
        </div>
      </section>

      <CheckReport check={c.check} worth={c.worth} />
    </div>
  );
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await pageUser();
  const { id } = await params;
  return runAs(user, () => ReportInner({ id }));
}
