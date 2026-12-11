import { aiEnabled } from "@/lib/ai";
import { ebayEnabled } from "@/lib/pricing";
import { authConfigured } from "@/lib/session";
import SettingsView from "./SettingsView";

export const metadata = { title: "Settings" };

export default function Settings() {
  return <SettingsView ai={aiEnabled()} ebayKeys={ebayEnabled()} auth={authConfigured()} appUrl={process.env.APP_URL ?? ""} />;
}
