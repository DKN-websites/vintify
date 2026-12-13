"use client";
import { useEffect, useState } from "react";
import { BellRing, CalendarClock, ClipboardCopy, Download, RefreshCw } from "lucide-react";
import type { Item } from "@/lib/items";
import { PLATFORM_RULES } from "@/lib/platforms";
import { BEST_TIMES, REPOST_TIPS, friendlyTime, goodTimeNow, listingHealth, nextBestTime } from "@/lib/selling";
import type { ListingDraft, Platform } from "@/lib/types";

interface Reminder { platform: Platform; kind: "post" | "repost"; due_at: string }

const HEALTH_STYLE = {
  new: "bg-zinc-100 text-zinc-700",
  check: "bg-sky-50 text-sky-700",
  ok: "bg-brand-50 text-brand-700",
  slow: "bg-amber-50 text-amber-800",
  repost: "bg-red-50 text-red-700",
};

/**
 * The listing helper under each platform's listing: copy everything in one go, save the cleaned-up
 * photos to the phone, see the best time to post, get a reminder, and (once it's live) check whether
 * it's getting enough views or needs reposting.
 */
export default function SellHelper({ item, listing, onItem, onRepost, busy }: {
  item: Item; listing: ListingDraft; onItem: (i: Item) => void; onRepost: (url?: string) => void; busy: boolean;
}) {
  const p = listing.platform;
  const site = PLATFORM_RULES[p].name;
  const pl = item.platform_listings.find((x) => x.platform === p);
  const live = pl?.status === "live";
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    fetch(`/api/items/${item.id}/reminders`).then((r) => r.json()).then((j) => setReminders(j.reminders ?? [])).catch(() => {});
  }, [item.id, pl?.listed_at]);

  const flash = (m: string) => { setMsg(m); setErr(""); setTimeout(() => setMsg(""), 2500); };

  // ---- copy and photos ----
  const whole = [listing.title, listing.description, `Price: £${listing.price}`, ...Object.entries(listing.fields).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join("\n\n");
  async function copyAll() {
    await navigator.clipboard.writeText(whole);
    flash("Copied. Paste it into the notes app or straight into " + site + ".");
  }
  async function savePhotos() {
    setErr("");
    const files = await Promise.all(item.photos.map(async (ph, i) => {
      const name = ph.enhanced_file ?? ph.original_file;
      const blob = await (await fetch(`/api/files/${name}`)).blob();
      return new File([blob], `photo-${i + 1}.jpg`, { type: blob.type || "image/jpeg" });
    }));
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      try { await navigator.share({ files, title: listing.title || "Photos" }); return; } catch { /* cancelled: fall back to downloads */ }
    }
    for (const f of files) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(f); a.download = f.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    flash(`Saved ${files.length} photo${files.length === 1 ? "" : "s"}.`);
  }

  // ---- reminders ----
  async function remind(kind: "post" | "repost", cancel = false) {
    const res = await fetch(`/api/items/${item.id}/reminders`, { method: cancel ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform: p, kind }) });
    const j = await res.json();
    if (!res.ok) return setErr(j.error);
    setReminders(j.reminders);
    if (!cancel) flash("Reminder set. You'll get a notification in Vintify.");
  }
  const reminder = (kind: "post" | "repost") => reminders.find((r) => r.platform === p && r.kind === kind);
  const next = nextBestTime(p, now);
  const goodNow = goodTimeNow(p, now);

  // ---- views and likes ----
  const [views, setViews] = useState(pl?.views?.toString() ?? "");
  const [likes, setLikes] = useState(pl?.likes?.toString() ?? "");
  useEffect(() => { setViews(pl?.views?.toString() ?? ""); setLikes(pl?.likes?.toString() ?? ""); }, [pl?.views, pl?.likes]);
  const num = (s: string) => (s.trim() === "" ? null : Math.max(0, Math.round(Number(s))));
  async function saveStats() {
    const res = await fetch(`/api/items/${item.id}/stats`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform: p, views: num(views), likes: num(likes) }) });
    const j = await res.json();
    if (!res.ok) return setErr(j.error);
    onItem(j);
    flash("Saved.");
  }
  const health = live ? listingHealth(pl!.listed_at ?? pl!.updated_at, pl!.views, pl!.likes, now) : null;
  const [newUrl, setNewUrl] = useState("");
  const [reposting, setReposting] = useState(false);

  const postRem = reminder("post"), repostRem = reminder("repost");
  return (
    <div className="space-y-4 rounded-xl border border-zinc-200 p-4">
      <div>
        <div className="text-sm font-semibold text-ink">Post it on {site}</div>
        <p className="text-xs text-zinc-500">
          {PLATFORM_RULES[p].automation === "official_api"
            ? "Use Publish to eBay above, or copy it across yourself."
            : `${site} doesn't let other apps post for you, so copy it across. It takes about a minute.`}
        </p>
      </div>

      {p !== "ebay" && !live && (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-700">
          <li>Tap <b>Save photos</b> (on a phone they go to your camera roll or straight into the {site} app).</li>
          <li>Open {site}, start a new listing and add the photos.</li>
          <li>Use the <b>Copy</b> buttons above for the title, description and price.</li>
          <li>Pick brand, size, condition and category from the form fields list.</li>
          <li>Post it, then paste the link below and press <b>Mark listed</b>.</li>
        </ol>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={savePhotos} disabled={!item.photos.length}><Download className="h-4 w-4" /> Save photos</button>
        <button className="btn-ghost" onClick={copyAll}><ClipboardCopy className="h-4 w-4" /> Copy whole listing</button>
      </div>

      <div className="rounded-lg bg-zinc-50 p-3 text-sm">
        <div className="flex items-center gap-2 font-medium text-ink"><CalendarClock className="h-4 w-4 text-brand-600" /> Best time to post</div>
        <p className="mt-1 text-zinc-600">{BEST_TIMES[p].summary}</p>
        <p className="mt-1">{goodNow ? <b className="text-brand-700">Now is a good time.</b> : <>Next good time: <b>{friendlyTime(next, now)}</b> (UK time)</>}</p>
        {!live && (
          postRem ? (
            <p className="mt-2 text-xs text-zinc-600"><BellRing className="mr-1 inline h-3.5 w-3.5" />Reminder set for {friendlyTime(new Date(postRem.due_at), now)}. <button className="underline" onClick={() => remind("post", true)}>Cancel</button></p>
          ) : !goodNow && (
            <button className="btn-ghost btn-sm mt-2" onClick={() => remind("post")}><BellRing className="h-4 w-4" /> Remind me {friendlyTime(next, now).toLowerCase()}</button>
          )
        )}
      </div>

      {live && health && (
        <div className="space-y-3 rounded-lg bg-zinc-50 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink">Is it getting seen?</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${HEALTH_STYLE[health.level]}`}>{health.title}</span>
          </div>
          <p className="text-zinc-600">{health.detail}</p>
          {p !== "ebay" && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="block"><span className="text-xs text-zinc-500">Views</span><input className="input w-24" inputMode="numeric" value={views} onChange={(e) => setViews(e.target.value.replace(/\D/g, ""))} /></label>
              <label className="block"><span className="text-xs text-zinc-500">{p === "vinted" ? "Favourites" : "Likes"}</span><input className="input w-24" inputMode="numeric" value={likes} onChange={(e) => setLikes(e.target.value.replace(/\D/g, ""))} /></label>
              <button className="btn-ghost" disabled={busy || (views === "" && likes === "")} onClick={saveStats}>Save</button>
            </div>
          )}
          {p !== "ebay" && <p className="text-xs text-zinc-500">Find these on your listing in {site}. On a computer, the Vintify extension can read them for you: open your listing and press <i>Send views to Vintify</i>.</p>}
          {(health.level === "slow" || health.level === "repost") && (
            <>
              <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-700">{REPOST_TIPS[p].map((t) => <li key={t}>{t}</li>)}</ul>
              <div className="flex flex-wrap items-center gap-2">
                {repostRem ? (
                  <span className="text-xs text-zinc-600"><BellRing className="mr-1 inline h-3.5 w-3.5" />Repost reminder: {friendlyTime(new Date(repostRem.due_at), now)}. <button className="underline" onClick={() => remind("repost", true)}>Cancel</button></span>
                ) : !goodNow && (
                  <button className="btn-ghost btn-sm" onClick={() => remind("repost")}><BellRing className="h-4 w-4" /> Remind me to repost {friendlyTime(next, now).toLowerCase()}</button>
                )}
                {p !== "ebay" && <button className="btn-ghost btn-sm" onClick={() => setReposting(true)}><RefreshCw className="h-4 w-4" /> I&apos;ve reposted it</button>}
              </div>
              {reposting && (
                <div className="flex flex-wrap items-center gap-2">
                  <input className="input max-w-xs" placeholder={`New ${site} link (optional)`} value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
                  <button className="btn-primary btn-sm" disabled={busy} onClick={() => { onRepost(newUrl || undefined); setNewUrl(""); setReposting(false); }}>Save</button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {msg && <p className="text-xs text-brand-700">{msg}</p>}
      {err && <p className="text-xs text-red-700">{err}</p>}
    </div>
  );
}
