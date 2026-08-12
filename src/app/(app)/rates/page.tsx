import { RatesManager } from "@/components/rates/rates-manager";
import { getRecentRateChanges, getSections } from "@/server/queries";

export const metadata = { title: "Rates" };

export default async function RatesPage() {
  const [sections, recentChanges] = await Promise.all([
    getSections(),
    getRecentRateChanges(20),
  ]);

  return <RatesManager sections={sections} recentChanges={recentChanges} />;
}
