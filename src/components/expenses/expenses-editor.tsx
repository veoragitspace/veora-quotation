"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useToast } from "@/components/toast";
import { Button, Card, ConfirmDelete, DebouncedInput } from "@/components/ui";
import { inputCls, labelCls } from "@/components/styles";
import { fmt, fmt2, num } from "@/lib/money";
import {
  createExpenseAction,
  deleteExpenseAction,
  updateExpenseAction,
  updateSettingsAction,
} from "@/server/actions/settings";
import type { OverheadSummary } from "@/server/dto";

/**
 * Fixed expenses — the number most workshops quote without.
 *
 * Rent, wages and EMIs are paid whether or not a job is running, so a price
 * that only covers materials is a price that loses money. This screen turns a
 * monthly figure into a per-day rate that the quote builder charges against
 * each project's days.
 */
export function ExpensesEditor({ overheads }: { overheads: OverheadSummary }) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) router.refresh();
      else toast.error(res.error ?? "That did not work.");
    });

  return (
    <>
      <h2 className="display mb-1 text-lg font-semibold text-slate-900">Fixed expenses</h2>
      <p className="mb-4 max-w-2xl text-xs leading-relaxed text-slate-500">
        Everything you pay monthly whether or not a project is running. When you build a quotation
        you enter how many days that job occupies the workshop, and it carries that share of these
        costs into its COGS — so the margin you see is the margin you actually keep.
      </p>

      {/* overflow-hidden: the tinted footer row has square corners and would
          otherwise poke through the card's rounded ones. */}
      <Card className="overflow-hidden">
        {overheads.expenses.length === 0 && (
          <div className="border-b border-slate-100 px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-700">No expenses listed yet</p>
            <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-500">
              Add every cost you pay monthly whether or not a job is running — wages, factory
              rent, electricity, machine EMIs, admin. Until something is listed here, quotations
              carry <b className="text-slate-700">no overhead at all</b> and the margin they show
              will be flattering.
            </p>
          </div>
        )}
        {overheads.expenses.map((e) => (
          <div key={e.id} className="border-b border-slate-100 px-3 py-2.5 last:border-0">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label className={labelCls}>Expense</label>
                <DebouncedInput
                  value={e.name}
                  placeholder="e.g. Factory rent"
                  onCommit={(name) => run(() => updateExpenseAction({ id: e.id, name }))}
                  className={`${inputCls} font-medium`}
                />
              </div>
              <div className="w-36 shrink-0">
                <label className={labelCls}>₹ per month</label>
                <DebouncedInput
                  value={e.amount}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  onCommit={(amount) =>
                    run(() => updateExpenseAction({ id: e.id, amount: num(amount) }))
                  }
                  className={`${inputCls} tnum text-right font-semibold`}
                />
              </div>
              <div className="pb-0.5">
                <ConfirmDelete
                  label="Remove this expense"
                  onConfirm={() => run(() => deleteExpenseAction(e.id))}
                />
              </div>
            </div>
          </div>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2.5">
          <Button size="sm" className="border-dashed" onClick={() => run(createExpenseAction)}>
            <Plus size={13} /> Add expense
          </Button>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>÷</span>
            <DebouncedInput
              value={overheads.divisor}
              type="number"
              inputMode="decimal"
              step="any"
              onCommit={(v) =>
                run(() => updateSettingsAction({ overheadDivisor: num(v) || 30 }))
              }
              className={`${inputCls} tnum w-16 text-center`}
            />
            <span>working days per month</span>
          </div>
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card className="p-3 text-center">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Total monthly
          </div>
          <div className="tnum display text-xl font-bold text-slate-900">
            {fmt(overheads.monthlyTotal)}
          </div>
        </Card>
        <div
          className="rounded-2xl border p-3 text-center shadow-sm"
          style={{ borderColor: "#e50914", background: "#fff7f6" }}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Cost per working day
          </div>
          <div className="tnum display text-xl font-bold text-accent">
            {fmt2(overheads.perDay)}
          </div>
        </div>
      </div>

      <p className="mx-auto mt-4 max-w-2xl text-center text-[11px] leading-relaxed text-slate-400">
        Worked example: {fmt(overheads.monthlyTotal)} per month ÷ {overheads.divisor} working days
        = {fmt2(overheads.perDay)} a day. A job that ties up the workshop for 10 days carries{" "}
        <b className="text-slate-600">{fmt(overheads.perDay * 10)}</b> of fixed cost before a
        single sheet of ply is counted.
      </p>
    </>
  );
}
