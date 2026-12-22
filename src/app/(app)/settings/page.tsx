import { aiEnabled } from "@/lib/ai";
import { ebayEnabled } from "@/lib/pricing";
import { pageUser } from "@/lib/auth";
import SettingsView from "./SettingsView";

export const metadata = { title: "Settings" };

export default async function Settings() {
  const { user, plan } = await pageUser();
  return <SettingsView ai={aiEnabled()} ebayKeys={ebayEnabled()} email={user.email} planName={user.is_admin ? "Owner (Pro, free)" : plan.name} canPost={plan.items > 0} admin={!!user.is_admin} appUrl={process.env.APP_URL ?? ""} />;
}
