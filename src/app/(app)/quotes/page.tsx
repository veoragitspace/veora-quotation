import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { QuoteRowActions } from "@/components/quotes/quote-row-actions";
import { Card, EmptyState, StatusPill } from "@/components/ui";
import { inputCls } from "@/components/styles";
import { fmt } from "@/lib/money";
import { getQuotes, type QuoteListItemDTO } from "@/server/queries";

export const metadata = { title: "Quotations" };

/** Group by issue month, newest first — how anyone actually looks for a job. */
function groupByMonth(quotes: QuoteListItemDTO[]) {
  const groups: { key: string; items: QuoteListItemDTO[] }[] = [];
  for (const q of quotes) {
    const d = new Date(q.issuedOn);
    const key = Number.isNaN(d.getTime())
      ? "Undated"
      : d.toLocaleString("en-IN", { month: "long", year: "numeric" });
    const existing = groups.find((g) => g.key === key);
    if (existing) existing.items.push(q);
    else groups.push({ key, items: [q] });
  }
  return groups;
}

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q: search } = await searchParams;
  const quotes = await getQuotes(search);
  const groups = groupByMonth(quotes);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="display mr-auto text-lg font-semibold text-slate-900">Quotations</h2>
        <form method="get" className="relative">
          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            name="q"
            defaultValue={search ?? ""}
            placeholder="Client, number, site…"
            aria-label="Search quotations"
            className={`${inputCls} w-52 pl-8`}
          />
        </form>
        <Link
          href="/quotes/new"
          className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
        >
          <Plus size={15} /> New
        </Link>
      </div>

      {quotes.length === 0 && (
        <EmptyState
          title={search ? `Nothing matches “${search}”` : "No quotations yet"}
          hint={
            search
              ? "Try a shorter search, or clear it to see everything."
              : "Start one and it will be saved here automatically as you build it."
          }
          action={
            search ? (
              <Link
                href="/quotes"
                className="text-xs font-semibold text-accent underline decoration-dotted"
              >
                Clear search
              </Link>
            ) : (
              <Link
                href="/quotes/new"
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white"
              >
                <Plus size={15} /> New quotation
              </Link>
            )
          }
        />
      )}

      <div className="space-y-5">
        {groups.map((g) => (
          <div key={g.key}>
            <div className="mb-1.5 flex items-baseline gap-2 px-1">
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                {g.key}
              </span>
              <span className="text-[10px] text-slate-400">
                {g.items.length} quotation{g.items.length === 1 ? "" : "s"}
              </span>
              <span className="h-px flex-1 self-center bg-slate-200" />
            </div>

            <div className="space-y-2">
              {g.items.map((q) => (
                <Card key={q.id} className="flex items-center gap-3 p-3">
                  <Link href={`/quotes/${q.id}`} className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-bold text-accent">{q.qno ?? "Draft"}</span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {q.clientName}
                      </span>
                      <StatusPill status={q.status} />
                      {q.revisionCount > 1 && (
                        <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-bold text-slate-500">
                          Rev {q.revisionLabel}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {new Date(q.issuedOn).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      · {q.projectType} · {q.unitCount} unit{q.unitCount === 1 ? "" : "s"}
                      {q.site ? ` · ${q.site}` : ""}
                    </div>
                  </Link>

                  <div className="shrink-0 text-right">
                    <div className="tnum text-sm font-bold text-slate-900">
                      {fmt(q.grandTotal)}
                    </div>
                    <div
                      className="tnum text-[10px] font-medium"
                      style={{ color: q.netMargin >= 0 ? "#047857" : "#dc2626" }}
                    >
                      {fmt(q.netMargin)} margin
                    </div>
                  </div>

                  <QuoteRowActions quoteId={q.id} />
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
