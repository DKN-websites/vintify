import { listNotifications } from "@/lib/notify";
import NotificationsView from "./NotificationsView";

export const metadata = { title: "Notifications" };

export default function Notifications() {
  return <NotificationsView initial={listNotifications()} />;
}
