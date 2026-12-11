import { NextResponse } from "next/server";
import { listNotifications, markRead, unreadCount } from "@/lib/notify";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ unread: unreadCount(), items: listNotifications() });
}

/** Mark all as read. */
export async function POST() {
  markRead();
  return NextResponse.json({ ok: true });
}
