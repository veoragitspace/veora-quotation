import { notFound } from "next/navigation";
import { QuoteBuilder } from "@/components/quote/builder";
import { getClients, getOverheads, getQuoteWithRevision, getSections, getSettings } from "@/server/queries";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getQuoteWithRevision(id);
  return { title: data?.quote.qno ?? "Quotation" };
}

export default async function QuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ revision?: string }>;
}) {
  const { id } = await params;
  const { revision: revisionId } = await searchParams;

  const [data, sections, clients, settings, overheads] = await Promise.all([
    getQuoteWithRevision(id, revisionId),
    getSections(),
    getClients(),
    getSettings(),
    getOverheads(),
  ]);

  if (!data) notFound();

  return (
    <QuoteBuilder
      // Remounting on revision change resets the builder's draft cleanly rather
      // than relying on an effect to notice the swap.
      key={data.revision.id}
      quote={data.quote}
      revision={data.revision}
      sections={sections}
      clients={clients}
      settings={settings}
      overhead={{
        monthly: overheads.monthlyTotal,
        divisor: overheads.divisor,
        perDay: overheads.perDay,
      }}
    />
  );
}
