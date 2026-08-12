import { ExpensesEditor } from "@/components/expenses/expenses-editor";
import { getOverheads } from "@/server/queries";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage() {
  const overheads = await getOverheads();
  return <ExpensesEditor overheads={overheads} />;
}
