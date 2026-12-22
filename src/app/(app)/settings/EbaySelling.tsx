"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Loader2, Plug } from "lucide-react";
import { ROYAL_MAIL_PRICES, SIMPLE_DELIVERY_PRICES, postageGuide } from "@/lib/postage";
import { jsonBody, send, type Sent } from "@/lib/send";

interface Option { id: string; name: string; detail: string }
export interface EbayStatus {
  configured: boolean; connected: boolean; username: string | null; accountType: "BUSINESS" | "INDIVIDUAL" | null; postcode: string;
  policies: { fulfillmentPolicyId: string; returnPolicyId: string } | null; missing: string[]; options: { postage: Option[]; returns: Option[] }; error: string | null;
}

export function Row({ ok, label, children }: { ok: boolean; label: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-4">
      {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />}
      <div className="min-w-0 flex-1"><div className="text-sm font-medium text-ink">{label}</div>{children && <div className="mt-1 text-sm text-zinc-600">{children}</div>}</div>
    </div>
  );
}
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="font-medium text-brand-700 underline" href={href} target="_blank" rel="noreferrer">{children}</a>;

/** Connecting eBay and the postage and returns choices it needs, explained for someone who has never sold there. */
export function EbaySelling({ canPost, ownerSetup }: { canPost: boolean; ownerSetup: React.ReactNode }) {
  const [s, setS] = useState<EbayStatus | null>(null);
  const [postcode, setPostcode] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const res = await send<EbayStatus>("/api/ebay/status");
    if (!res.ok) return setErr(res.error);
    setS(res.data); setPostcode(res.data.postcode);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(name: string, fn: () => Promise<Sent<unknown>>) {
    setBusy(name); setErr("");
    const res = await fn();
    if (res.ok) await load(); else setErr(res.error);
    setBusy("");
  }
  const isPrivate = s?.accountType === "INDIVIDUAL";

  return (
    <section id="ebay" className="card scroll-mt-24 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="font-semibold text-ink">Selling on eBay</h2>
          <p className="text-sm text-zinc-600">With an eBay business account, Vintify can post your listings for you and spot when they sell. {!canPost && <>Posting is part of <Link className="font-medium text-brand-700 underline" href="/billing">Pro</Link>.</>}</p>
        </div>
        {s?.connected ? (
          <button className="btn-ghost" disabled={!!busy} onClick={() => act("disc", () => send("/api/ebay/disconnect", { method: "POST" }))}>Disconnect</button>
        ) : s?.configured ? (
          <a className="btn-primary" href="/api/ebay/connect"><Plug className="h-4 w-4" /> Connect eBay</a>
        ) : null}
      </div>
      {err && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      {!s ? !err && <Loader2 className="mt-4 h-5 w-5 animate-spin text-zinc-400" /> : (
        <div className="mt-4 divide-y divide-zinc-100 border-t border-zinc-100">
          {!s.configured && <Row ok={false} label="Posting to eBay isn't switched on yet">{ownerSetup || "We're still setting this up. Until then, open any item and Vintify gives you everything to copy into eBay yourself."}</Row>}
          {!s.connected && <Row ok={false} label="Which eBay account do you need?"><AccountTypes /></Row>}
          {s.connected && (
            <>
              <Row ok label={`Connected${s.username && s.username !== "connected" ? ` as ${s.username}` : ""}`} />
              {isPrivate ? (
                <Row ok={false} label="This is a private eBay account, so Vintify can't post for you">
                  <p>eBay only lets business accounts post from other apps. You can still sell on eBay:</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    <li>Open your item in Vintify and choose the eBay tab.</li>
                    <li>Copy the title, description and price into eBay&apos;s own sell page.</li>
                    <li>eBay sorts the postage out with you there. It calls this Simple Delivery: it sets the price from the size and weight, the buyer normally pays it, and eBay gives you the label. <Out href={SIMPLE_DELIVERY_PRICES}>See eBay&apos;s postage prices</Out></li>
                  </ol>
                  <div className="mt-4"><AccountTypes /></div>
                </Row>
              ) : (
                <>
                  {s.accountType === "BUSINESS" && <Row ok label="Business account">Vintify can post for you.</Row>}
                  {s.accountType === null && !s.error && <Row ok={false} label="Is this a business account?">eBay didn&apos;t tell us. Posting only works with a business one. <div className="mt-3"><AccountTypes /></div></Row>}
                  {s.error ? <Row ok={false} label="eBay couldn't be reached"><p>{s.error}</p><button className="btn-ghost btn-sm mt-2" onClick={() => act("load", async () => ({ ok: true, data: null }) as unknown as Sent<unknown>)}>Try again</button></Row> : (
                    <>
                      <Row ok={Boolean(s.postcode)} label="Your postcode">
                        <p>Where you post from. eBay shows buyers the area, not your address.</p>
                        <div className="mt-2 flex gap-2">
                          <input className="input max-w-40" aria-label="Postcode" autoComplete="postal-code" placeholder="e.g. SW1A 1AA" value={postcode} onChange={(e) => setPostcode(e.target.value)} />
                          <button className="btn-ghost" disabled={!!busy || !postcode} onClick={() => act("pc", () => send("/api/ebay/status", jsonBody({ postcode })))}>Save</button>
                        </div>
                      </Row>
                      <Postage s={s} busy={busy} act={act} />
                      <Returns s={s} busy={busy} act={act} />
                      <Row ok={!s.missing.includes("payment") && !s.missing.includes("opt_in")} label="Payment">Buyers pay eBay as soon as they buy, and eBay pays your bank account. There&apos;s nothing to choose: Vintify sets this up when you save your postage or returns.</Row>
                      <Row ok label="When something sells">Vintify checks eBay regularly and tells you to take the item down from Vinted and Depop. If it sells there first, Vintify ends the eBay listing it posted for you.</Row>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** Private or business, using eBay's own rule. */
function AccountTypes() {
  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        <li><b className="text-ink">Private account:</b> for selling your own things, like clothes you no longer wear. Vintify writes the listing and you copy it into eBay.</li>
        <li><b className="text-ink">Business account:</b> eBay says you must have one if you buy things to resell. Vintify can then post for you. eBay takes selling fees, and buyers can send things back.</li>
      </ul>
      <p>Changing a private account to a business one can&apos;t normally be undone, so read <Out href="https://www.ebay.co.uk/help/policies/selling-policies/business-seller-policy?id=4710">eBay&apos;s business seller rules</Out> first. To change, sign in to eBay and go to My eBay, Account settings, Personal information, then Edit next to Account type.</p>
    </div>
  );
}

type Act = (name: string, fn: () => Promise<Sent<unknown>>) => void;
const Pick = ({ label, options, value, disabled, onChange }: { label: string; options: Option[]; value?: string; disabled: boolean; onChange: (id: string) => void }) => (
  <label className="mt-2 block max-w-md"><span className="label mb-1 block">{label}</span>
    <select className="input" value={value ?? options[0]?.id} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.id} value={o.id}>{o.name}{o.detail && ` (${o.detail})`}</option>)}
    </select>
  </label>
);

function Postage({ s, busy, act }: { s: EbayStatus; busy: string; act: Act }) {
  const guide = postageGuide();
  const [label, setLabel] = useState("Small parcel");
  const [price, setPrice] = useState("");
  const have = s.options.postage;
  const form = (
    <div className="space-y-3">
      <div className="rounded-xl bg-zinc-50 p-3">
        <p className="font-medium text-ink">What should I charge?</p>
        <p className="mt-1">About what it costs you to post. Royal Mail 2nd Class goes by size{guide.checked && `, and these prices were checked on ${guide.checked}`}:</p>
        <ul className="mt-2 space-y-2">
          {guide.sizes.map((g) => (
            <li key={g.label} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="min-w-0 flex-1 basis-52"><b className="text-ink">{g.label}{g.price && `, ${g.price}`}:</b> {g.fits}.</span>
              <button type="button" className="btn-ghost btn-sm" onClick={() => { setLabel(g.label); setPrice(g.amount?.toFixed(2) ?? ""); }}>Use this</button>
            </li>
          ))}
        </ul>
        <p className="mt-2"><Out href={ROYAL_MAIL_PRICES}>Check today&apos;s Royal Mail prices</Out>. Add a little if you buy bags or boxes.</p>
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("post", () => send("/api/ebay/policies", jsonBody({ postage: { label, price: price.trim() === "" ? NaN : Number(price.replace(",", ".")) } }))); }}>
        <label className="block"><span className="label mb-1 block">Name (only you see it)</span><input className="input w-44" maxLength={25} value={label} onChange={(e) => setLabel(e.target.value)} /></label>
        <label className="block"><span className="label mb-1 block">Buyer pays £</span><input className="input w-28" inputMode="decimal" placeholder="0 = free" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <button className="btn-primary" disabled={!!busy || !price.trim() || !label.trim()}>{busy === "post" && <Loader2 className="h-4 w-4 animate-spin" />} Save postage</button>
      </form>
    </div>
  );
  return (
    <Row ok={have.length > 0} label="Postage">
      <p>How the item gets to the buyer, and what they pay for it. The buyer pays this on top of your price, then you buy the postage and send it by Royal Mail 2nd Class within 2 working days.</p>
      {have.length > 0 ? (
        <>
          <Pick label="Usual postage (you can change it for each item)" options={have} value={s.policies?.fulfillmentPolicyId} disabled={!!busy} onChange={(id) => act("pick", () => send("/api/ebay/policies", jsonBody({ postage: id }, "PATCH")))} />
          <details className="mt-3"><summary className="cursor-pointer font-medium text-brand-700">Add another price, such as for bigger items</summary><div className="mt-3">{form}</div></details>
          <p className="mt-2 text-xs">Changing this affects new listings only. Listings already on eBay keep their price until you update them from the item page.</p>
        </>
      ) : <div className="mt-3">{form}</div>}
    </Row>
  );
}

function Returns({ s, busy, act }: { s: EbayStatus; busy: string; act: Act }) {
  const [days, setDays] = useState(30);
  const [paidBy, setPaidBy] = useState<"SELLER" | "BUYER">("SELLER");
  const have = s.options.returns;
  return (
    <Row ok={have.length > 0} label="Returns">
      <p>How long a buyer has to send something back. When you sell as a business, UK law gives online buyers at least 14 days to change their mind, so &ldquo;no returns&rdquo; isn&apos;t an option. <Out href="https://www.gov.uk/accepting-returns-and-giving-refunds/distance-selling">Read the rule on GOV.UK</Out></p>
      {have.length > 0 ? (
        <Pick label="Returns Vintify uses" options={have} value={s.policies?.returnPolicyId} disabled={!!busy} onChange={(id) => act("pick", () => send("/api/ebay/policies", jsonBody({ returns: id }, "PATCH")))} />
      ) : (
        <>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act("ret", () => send("/api/ebay/policies", jsonBody({ returns: { days, paidBy } }))); }}>
            <label className="block"><span className="label mb-1 block">Time to return</span>
              <select className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={14}>14 days</option><option value={30}>30 days (usual)</option><option value={60}>60 days</option></select>
            </label>
            <label className="block"><span className="label mb-1 block">Who pays to send it back?</span>
              <select className="input" value={paidBy} onChange={(e) => setPaidBy(e.target.value as "SELLER" | "BUYER")}><option value="SELLER">I pay</option><option value="BUYER">The buyer pays</option></select>
            </label>
            <button className="btn-primary" disabled={!!busy}>{busy === "ret" && <Loader2 className="h-4 w-4 animate-spin" />} Save returns</button>
          </form>
          <p className="mt-2 text-xs">eBay&apos;s <Out href="https://www.ebay.co.uk/help/policies/selling-policies/business-seller-policy?id=4710">business seller rules</Out> say not to charge buyers for return postage, so &ldquo;I pay&rdquo; is the safe choice. If an item is faulty or not as described, you always pay.</p>
        </>
      )}
    </Row>
  );
}
