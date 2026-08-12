import { ClientsManager } from "@/components/clients/clients-manager";
import { getClients } from "@/server/queries";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const clients = await getClients();
  return <ClientsManager clients={clients} />;
}
