import { pageUser, runAs } from "@/lib/auth";
import { listNotifications } from "@/lib/notify";
import NotificationsView from "./NotificationsView";

export const metadata = { title: "Notifications" };

function NotificationsInner() {
  return <NotificationsView initial={listNotifications()} />;
}

export default async function Notifications() {
  const { user } = await pageUser();
  return runAs(user, () => NotificationsInner());
}
