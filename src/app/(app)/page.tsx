import { ArrowRight, Clock, FileText, Plus, TrendingUp, Trophy } from "lucide-react";
import Link from "next/link";
import { Card, EmptyState, SectionHead, StatusPill } from "@/components/ui";
import { fmt, fmtCompact, fmtPct } from "@/lib/money";
import { getDashboard } from "@/server/queries";

export const metadata = { title: "Dashboard" };

/** How the money splits across project types, as a proportional bar. */
function TypeBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full bg-accent/70" style={{ width: `${pct}%` }} />
    </div>
  );
}

function HeadlineStat({
  label,
  value,
  sub,
  icon,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
        {icon}
        {label}
      </div>
      <div
        className="tnum display mt-1 text-2xl font-bold text-slate-900"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>
    </Card>
  );
}

export default async function DashboardPage() {
  const d = await getDashboard();
  const maxTypeValue = Math.max(0, ...d.byProjectType.map((t) => t.value));
  const nothingYet = d.recentQuotes.length === 0;

  if (nothingYet) {
    return (
      <div className="mx-auto max-w-lg pt-10">
        <EmptyState
          title="No quotations yet"
          hint="Build your first one and this page starts tracking pipeline value, win rate and the margin you actually earn on the work you win."
          action={
            <Link
              href="/quotes/new"
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
            >
              <Plus size={15} /> New quotation
            </Link>
          }
        />
        <p className="mt-4 text-center text-xs text-slate-500">
          Before you quote, spend ten minutes in{" "}
          <Link href="/rates" className="font-semibold text-accent underline decoration-dotted">
            Rates
          </Link>{" "}
          replacing the starter costs with your real ones, and in{" "}
          <Link href="/expenses" className="font-semibold text-accent underline decoration-dotted">
            Expenses
          </Link>{" "}
          entering your monthly fixed costs. Everything downstream depends on those two numbers.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="display text-lg font-semibold text-slate-900">Overview</h2>
        <Link
          href="/quotes/new"
          className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-dark"
        >
          <Plus size={15} /> New quotation
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <HeadlineStat
          label="Pipeline"
          value={fmtCompact(d.pipelineValue)}
          sub={`${d.pipelineCount} quotation${d.pipelineCount === 1 ? "" : "s"} awaiting a decision`}
          icon={<FileText size={11} />}
        />
        <HeadlineStat
          label="Won"
          value={fmtCompact(d.wonValue)}
          sub={`${d.wonCount} accepted${d.lostCount > 0 ? ` · ${d.lostCount} lost` : ""}`}
          icon={<Trophy size={11} />}
          accent="#047857"
        />
        <HeadlineStat
          label="Win rate"
          value={d.wonCount + d.lostCount > 0 ? fmtPct(d.winRatePct, 0) : "—"}
          sub={
            d.wonCount + d.lostCount > 0
              ? `of ${d.wonCount + d.lostCount} decided`
              : "no decisions recorded yet"
          }
          icon={<TrendingUp size={11} />}
        />
        <HeadlineStat
          label="Margin on won work"
          value={d.wonValue > 0 ? fmtPct(d.avgMarginPct) : "—"}
          sub="share of revenue kept after cost"
          icon={<TrendingUp size={11} />}
          accent={d.avgMarginPct >= 0 ? "#047857" : "#dc2626"}
        />
      </div>

      {d.needsFollowUp.length > 0 && (
        <div className="mt-5">
          <SectionHead
            title="Needs a follow-up"
            right={
              <span className="whitespace-nowrap text-[10px] text-slate-400">
                sent over 14 days ago, still undecided
              </span>
            }
          />
          <Card className="divide-y divide-slate-100">
            {d.needsFollowUp.map((q) => (
              <Link
                key={q.id}
                href={`/quotes/${q.id}`}
                className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-amber-50/60"
              >
                <Clock size={14} className="shrink-0 text-amber-500" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-slate-900">
                    {q.qno ?? "Draft"} · {q.clientName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Sent {q.daysSinceSent} days ago with no reply
                  </div>
                </div>
                <div className="tnum shrink-0 text-sm font-bold text-slate-900">
                  {fmt(q.grandTotal)}
                </div>
                <ArrowRight size={14} className="shrink-0 text-slate-300" />
              </Link>
            ))}
          </Card>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div>
          <SectionHead title="Where the work is" />
          <Card className="p-3">
            {d.byProjectType.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">Nothing to break down yet.</p>
            ) : (
              <div className="space-y-3">
                {d.byProjectType.map((t) => (
                  <div key={t.type}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800">{t.type}</span>
                      <span className="tnum shrink-0 text-slate-500">
                        {fmt(t.value)}
                        <span className="ml-1.5 text-slate-400">
                          {t.count} quote{t.count === 1 ? "" : "s"}
                        </span>
                      </span>
                    </div>
                    <TypeBar value={t.value} max={maxTypeValue} />
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {fmtPct(t.marginPct)} margin
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div>
          <SectionHead
            title="Recent activity"
            right={
              <Link
                href="/quotes"
                className="whitespace-nowrap text-[11px] font-semibold text-slate-500 underline decoration-dotted hover:text-slate-800"
              >
                See all
              </Link>
            }
          />
          <Card className="divide-y divide-slate-100">
            {d.recentQuotes.map((q) => (
              <Link
                key={q.id}
                href={`/quotes/${q.id}`}
                className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-bold text-accent">{q.qno ?? "Draft"}</span>
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {q.clientName}
                    </span>
                    <StatusPill status={q.status} />
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {q.projectType}
                    {q.site ? ` · ${q.site}` : ""}
                  </div>
                </div>
                <div className="tnum shrink-0 text-right text-sm font-bold text-slate-900">
                  {fmt(q.grandTotal)}
                </div>
              </Link>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}
