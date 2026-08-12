import { SettingsForm } from "@/components/settings/settings-form";
import { getSettings } from "@/server/queries";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const settings = await getSettings();
  return <SettingsForm settings={settings} />;
}
