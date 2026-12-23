"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Download, Plus, PoundSterling, Shirt } from "lucide-react";
import { amount } from "@/components/SoldForm";
import { EmptyState, Figures, PAPER, PageHeader, SEGMENTS, segment } from "@/components/ui";
import { PLATFORM_RULES } from "@/lib/platforms";
import type { ProfitRow, SoldOn } from "@/lib/profit";
import { taxYearName, taxYearStart } from "@/lib/profit-dates";
import { jsonBody, send } from "@/lib/send";
import { PLATFORMS } from "@/lib/types";

const siteName = (s: SoldOn) => (s === "other" ? "Somewhere else" : PLATFORM_RULES[s].name);
const pounds = (n: number) => `${n < 0 ? "-" : ""}£${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const sum = (rows: ProfitRow[], of: (r: ProfitRow) => number | null) => rows.reduce((s, r) => s + (of(r) ?? 0), 0);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const PAGE = 40;

export default function ProfitView({ rows, today }: { rows: ProfitRow[]; today: string }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const sold = useMemo(() => rows.filter((r) => r.sold), [rows]);
  const stock = useMemo(() => rows.filter((r) => !r.sold), [rows]);
  const [tab, setTab] = useState<"sold" | "stock">(sold.length || !stock.length ? "sold" : "stock");
  const [open, setOpen] = useState<string | null>(null); // a row's ref, or "new"
  const [limit, setLimit] = useState(PAGE);

  const month = today.slice(0, 7), year = taxYearStart(today);
  const inMonth = sold.filter((r) => r.soldAt?.startsWith(month) && r.soldAt <= today), inYear = sold.filter((r) => r.soldAt && r.soldAt >= year && r.soldAt <= today);
  const unknown = sold.filter((r) => r.paid == null).length;
  const guessed = sold.some((r) => r.costsGuessed);
  const unsoldPaid = stock.filter((r) => r.paid != null);

  const list = tab === "sold" ? sold : stock;
  const groups = useMemo(() => {
    const out: { month: string; rows: ProfitRow[] }[] = [];
    for (const r of sold.slice(0, limit)) {
      const m = (r.soldAt ?? today).slice(0, 7);
      if (out.at(-1)?.month === m) out.at(-1)!.rows.push(r); else out.push({ month: m, rows: [r] });
    }
    return out;
  }, [sold, limit, today]);

  const done = () => { setOpen(null); startRefresh(() => router.refresh()); };
  const item = (r: ProfitRow) => <Row key={r.ref} r={r} today={today} open={open === r.ref} busy={refreshing} onOpen={() => setOpen(open === r.ref ? null : r.ref)} onDone={done} />;

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader title="Profit" subtitle="What you paid, what it sold for and what you really made." actions={<>
        {rows.length > 0 && <a href="/api/profit/csv" download className="btn-ghost"><Download className="h-4 w-4" /> Download</a>}
        <button className="btn-primary" onClick={() => setOpen(open === "new" ? null : "new")}><Plus className="h-4 w-4" /> Add something</button>
      </>} />

      {open === "new" && (
        <section className="card p-4 sm:p-5">
          <h2 className="text-base font-semibold text-ink">Add something you bought or sold</h2>
          <EntryForm today={today} onDone={(wasSold) => { setTab(wasSold ? "sold" : "stock"); done(); }} onCancel={() => setOpen(null)} />
        </section>
      )}

      <Figures items={[
        { label: "Profit this month", value: pounds(sum(inMonth, (r) => r.profit)), hint: `${plural(inMonth.length, "sale")} in ${monthName(month).split(" ")[0]}` },
        { label: "Profit this tax year", value: pounds(sum(inYear, (r) => r.profit)), hint: `${taxYearName(year)}, from 6 April` },
        { label: "Sales this tax year", value: pounds(sum(inYear, (r) => r.soldPrice)), hint: "Before taking off any costs" },
        { label: "Spent on unsold things", value: pounds(sum(unsoldPaid, (r) => r.paid)), hint: `${plural(unsoldPaid.length, "thing")} still to sell` },
      ]} />

      {unknown > 0 && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{unknown === 1 ? "One sale isn't counted in your profit yet, because Vintify doesn't know what you paid." : `${unknown} sales aren't counted in your profit yet, because Vintify doesn't know what you paid.`} Press <b>Add what you paid</b> next to {unknown === 1 ? "it" : "each one"}.</p>}

      <section className="space-y-3">
        <div className={SEGMENTS} role="group" aria-label="What to show">
          {([["sold", "Sold", sold.length], ["stock", "Not sold yet", stock.length]] as const).map(([id, label, n]) => (
            <button key={id} aria-pressed={tab === id} onClick={() => { setTab(id); setLimit(PAGE); }} className={segment(tab === id)}>{label} <span className="tabular-nums">{n}</span></button>
          ))}
        </div>

        {!list.length ? (
          <EmptyState icon={tab === "sold" ? PoundSterling : Shirt} title={tab === "sold" ? "No sales yet" : "Nothing waiting to sell"}
            body={tab === "sold" ? "Add something you've sold on any site and see what you really made. Things you mark as sold in Vintify show up here too." : "Add what you buy as you buy it, and you'll always know what you've spent."}
            action={open !== "new" && <button className="btn-primary" onClick={() => setOpen("new")}><Plus className="h-4 w-4" /> Add something</button>} />
        ) : tab === "stock" ? (
          <div className="card divide-y divide-zinc-200">{stock.slice(0, limit).map(item)}</div>
        ) : groups.map((g) => {
          // The whole month's total, even if only part of it is on show.
          const all = sold.filter((r) => (r.soldAt ?? today).startsWith(g.month));
          return (
            <div key={g.month} className="space-y-2 pt-2">
              <div className="flex items-baseline justify-between gap-3 px-1 text-sm"><h3 className="font-semibold text-ink">{monthName(g.month)}</h3><span className="text-zinc-600 tabular-nums">{pounds(sum(all, (r) => r.profit))} profit</span></div>
              <div className="card divide-y divide-zinc-200">{g.rows.map(item)}</div>
            </div>
          );
        })}
        {list.length > limit && <button className="btn-ghost" onClick={() => setLimit(limit + PAGE * 2)}>Show more</button>}
      </section>

      <div className="max-w-[70ch] space-y-2 text-xs leading-relaxed text-zinc-600">
        {guessed && <p>“About” means Vintify used the site&apos;s usual fee. Press Edit to put in the real fees and postage. eBay usually charges private sellers nothing.</p>}
        <p>If you take more than £1,000 in a tax year from trading, before costs, you need to tell HMRC. Selling your own used things usually doesn&apos;t count. <a className="font-medium text-brand-700 underline" href="https://www.gov.uk/guidance/check-if-you-need-to-tell-hmrc-about-your-income-from-online-platforms" target="_blank" rel="noreferrer">Check on GOV.UK</a>. This page is a record to help you, not tax advice.</p>
      </div>
    </div>
  );
}

function Row({ r, today, open, busy, onOpen, onDone }: { r: ProfitRow; today: string; open: boolean; busy: boolean; onOpen: () => void; onDone: () => void }) {
  const name = <span className="line-clamp-2 text-sm font-semibold text-ink">{r.name}</span>;
  const facts = [r.paid != null && `Paid ${pounds(r.paid)}`, r.sold && r.soldPrice != null && `${r.paid != null ? "sold" : "Sold"} for ${pounds(r.soldPrice)}`, r.costs > 0 && `${r.costsGuessed ? "about " : ""}${pounds(r.costs)} costs`].filter(Boolean).join(", ");
  return (
    <div className="p-4">
      <div className="flex items-center gap-3 sm:gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-zinc-100 text-zinc-500">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {r.image ? <img src={r.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Shirt className="h-5 w-5" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          {r.href ? <Link href={r.href} className="hover:underline">{name}</Link> : name}
          {facts && <p className="text-xs text-zinc-600 tabular-nums">{facts}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600">
            {r.soldOn && <span className={`badge ${r.soldOn === "other" ? "bg-zinc-100 text-zinc-700" : `${PAPER[r.soldOn]} text-ticket-ink`}`}>{siteName(r.soldOn)}</span>}
            {r.sold ? r.soldAt && day(r.soldAt) : r.boughtAt && `Bought ${day(r.boughtAt)}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-4">
          {r.profit != null && <span className={`text-base font-semibold tabular-nums ${r.profit < 0 ? "text-red-700" : "text-brand-700"}`}><span className="sr-only">Profit </span>{r.profit > 0 ? "+" : ""}{pounds(r.profit)}</span>}
          <button className={`${r.paid == null ? "btn-primary" : "btn-ghost"} btn-sm min-h-9`} aria-expanded={open} disabled={busy} onClick={onOpen}>{open ? "Close" : r.paid == null ? "Add what you paid" : !r.sold && r.own ? "It sold" : "Edit"}</button>
        </div>
      </div>
      {open && <EntryForm r={r} today={today} onDone={onDone} onCancel={onOpen} />}
    </div>
  );
}

/** Adds something new, or edits a row. Sales of things that are in Vintify are marked on the Selling page, so those only show the cost here. */
function EntryForm({ r, today, onDone, onCancel }: { r?: ProfitRow; today: string; onDone: (sold: boolean) => void; onCancel: () => void }) {
  const own = !r || r.own;
  const str = (n: number | null | undefined) => (n == null ? "" : String(n));
  const [f, setF] = useState({
    name: r?.name ?? "", paid: str(r?.paid), bought: r ? r.boughtAt ?? "" : today,
    sold: r?.sold ?? false, price: str(r?.soldPrice), on: r?.soldOn ?? ("vinted" as SoldOn), at: r?.soldAt ?? today,
    costs: r?.sold && !r.costsGuessed ? str(r.costs) : "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const paid = amount(f.paid), price = amount(f.price), costs = amount(f.costs);
    if ([paid, price, costs].some(Number.isNaN)) return setErr("Type amounts as numbers, like 12.50.");
    if (own && !f.name.trim()) return setErr("Give it a name, like Nike hoodie.");
    if (f.sold && price == null) return setErr("Add what it sold for.");
    if (f.sold && !f.at) return setErr("Add the date it sold.");
    setBusy(true); setErr("");
    const body = {
      ...(own && { name: f.name.trim() }), paid, bought_at: f.bought || null, costs: f.sold ? costs : null,
      ...(f.sold ? { sold_price: price, sold_at: f.at, ...(own && { sold_on: f.on }) } : own ? { sold_price: null, sold_on: null, sold_at: null } : {}),
    };
    const res = await send(r ? `/api/profit/${encodeURIComponent(r.ref)}` : "/api/profit", jsonBody(body, r ? "PATCH" : "POST"));
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    onDone(f.sold);
  }
  async function remove() {
    if (!r || !confirm(`Delete “${r.name}” from your Profit page?`)) return;
    setBusy(true);
    const res = await send(`/api/profit/${encodeURIComponent(r.ref)}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    onDone(r.sold);
  }
  const money = (k: "paid" | "price" | "costs", label: string, placeholder = "0.00") => (
    <label className="block"><span className="label mb-1 block">{label}</span><input className="input" inputMode="decimal" placeholder={placeholder} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} aria-invalid={Number.isNaN(amount(f[k]))} /></label>
  );

  return (
    <form onSubmit={save} className="mt-3 space-y-3 rounded-xl bg-zinc-50 p-3 sm:p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {own && <label className="col-span-2 block"><span className="label mb-1 block">What is it?</span><input className="input" autoFocus={!r} maxLength={200} placeholder="e.g. Nike hoodie" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>}
        {money("paid", "You paid, with postage £")}
        <label className="block"><span className="label mb-1 block">Bought on</span><input className="input" type="date" max={today} value={f.bought} onChange={(e) => set({ bought: e.target.value })} /></label>
      </div>
      {own && <label className="flex min-h-9 w-fit items-center gap-2 text-sm text-zinc-800"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={f.sold} onChange={(e) => set({ sold: e.target.checked })} /> It&apos;s sold</label>}
      {!own && !f.sold && <p className="text-xs text-zinc-600">When it sells, mark it as sold on the <Link href="/selling" className="font-medium text-brand-700 underline">Selling page</Link> and it moves over by itself.</p>}
      {f.sold && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {money("price", "Sold for £")}
          {own && <label className="block"><span className="label mb-1 block">Sold on</span><select className="input" value={f.on} onChange={(e) => set({ on: e.target.value as SoldOn })}>{[...PLATFORMS, "other" as const].map((s) => <option key={s} value={s}>{siteName(s)}</option>)}</select></label>}
          <label className="block"><span className="label mb-1 block">Date it sold</span><input className="input" type="date" max={today} value={f.at} onChange={(e) => set({ at: e.target.value })} /></label>
          {money("costs", "Fees and postage £", "Usual fee")}
        </div>
      )}
      <p className="text-xs text-zinc-600">Put 0 for something that was already yours.{f.sold && " Only count postage you paid yourself. Leave fees empty and Vintify uses the site's usual fee."}</p>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={busy}>Save</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
        {r?.own && <button type="button" className="btn-ghost ml-auto hover:text-red-600" disabled={busy} onClick={remove}>Delete</button>}
      </div>
    </form>
  );
}
