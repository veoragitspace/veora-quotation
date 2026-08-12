import { NewQuoteStarter } from "@/components/quotes/new-quote-starter";
import { getClients } from "@/server/queries";

export const metadata = { title: "New quotation" };

export default async function NewQuotePage() {
  const clients = await getClients();
  return <NewQuoteStarter clients={clients} />;
}
