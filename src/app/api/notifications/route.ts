import { NextResponse } from "next/server";
import { withUser } from "@/lib/auth";
import { listNotifications, markRead, unreadCount } from "@/lib/notify";

export const runtime = "nodejs";

export const GET = withUser(async () => {
  return NextResponse.json({ unread: unreadCount(), items: listNotifications() });
});

/** Mark all as read. */
export const POST = withUser(async () => {
  markRead();
  return NextResponse.json({ ok: true });
});
