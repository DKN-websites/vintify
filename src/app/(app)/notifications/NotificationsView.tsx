"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, Bell, BellRing, CheckCheck, PoundSterling, Clock, Radar, Settings2 } from "lucide-react";
import type { Notification } from "@/lib/notify";
import { send } from "@/lib/send";
import { EmptyState, PageHeader, SEGMENTS, segment } from "@/components/ui";

const ICON = { deal: { i: Radar, c: "bg-brand-50 text-brand-700" }, sale: { i: PoundSterling, c: "bg-violet-50 text-violet-700" }, delist: { i: AlertTriangle, c: "bg-red-50 text-red-700" }, stale: { i: Clock, c: "bg-amber-50 text-amber-700" }, reminder: { i: BellRing, c: "bg-sky-50 text-sky-700" }, system: { i: Settings2, c: "bg-zinc-100 text-zinc-600" } };

function when(s: string) {
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z");
  const m = Math.round((Date.now() - d.getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function NotificationsView({ initial }: { initial: Notification[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [err, setErr] = useState("");
  const unread = items.filter((n) => !n.read_at).length;
  const shown = tab === "unread" ? items.filter((n) => !n.read_at) : items;

  async function readAll() {
    const res = await send("/api/notifications", { method: "POST" });
    if (!res.ok) return setErr(res.error);
    setErr("");
    setItems(items.map((n) => ({ ...n, read_at: n.read_at ?? "now" })));
    router.refresh();
  }
  function open(n: Notification) {
    if (!n.read_at) void send(`/api/notifications/${n.id}`, { method: "PATCH" });
    setItems(items.map((x) => (x.id === n.id ? { ...x, read_at: "now" } : x)));
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" subtitle="New deals, sales, and reminders to take things down or freshen them up." actions={unread > 0 && <button onClick={readAll} className="btn-ghost"><CheckCheck className="h-4 w-4" /> Mark all read</button>} />
      {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
      <div className={SEGMENTS}>
        {(["all", "unread"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`capitalize ${segment(tab === t)}`}>{t}{t === "unread" && unread ? ` ${unread}` : ""}</button>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={Bell} title="You're all caught up" body="Vintify alerts you when a deal scores 60+, when an item sells and needs removing elsewhere, and when a listing has been live for 14 days." />
      ) : (
        <div className="card divide-y divide-zinc-200 overflow-hidden">
          {shown.map((n) => {
            const { i: Icon, c } = ICON[n.type];
            return (
              <Link key={n.id} href={n.href ?? "#"} onClick={() => open(n)} className={`flex gap-4 p-4 transition hover:bg-zinc-50 sm:p-5 ${n.read_at ? "" : "bg-brand-50/30"}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${c}`}><Icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span className={`text-sm ${n.read_at ? "font-medium text-zinc-700" : "font-semibold text-ink"}`}>{n.title}</span>
                    <span className="shrink-0 text-xs text-zinc-600">{when(n.created_at)}</span>
                  </span>
                  {n.body && <span className="mt-0.5 block text-sm text-zinc-600">{n.body}</span>}
                </span>
                {!n.read_at && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
