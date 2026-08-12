"use client";

import Link from "next/link";
import { Row, Stat, Toggle } from "@/components/ui";
import { ACCENT, inputCls, labelCls } from "@/components/styles";
import { fmt, fmt2, fmtPct, num } from "@/lib/money";
import { markupForTargetMargin, type Totals } from "@/lib/pricing";
import type { Draft } from "./types";

/**
 * Where cost becomes price.
 *
 * The left column is the levers, the right is the arithmetic they drive, shown
 * in full. Nothing here is hidden behind a summary — if you are going to give
 * away 8% you should be able to watch what it does to the margin as you type.
 */
export function CostingPanel({
  draft,
  totals,
  overhead,
  readOnly,
  onChange,
}: {
  draft: Draft;
  totals: Totals;
  overhead: { monthly: number; divisor: number; perDay: number };
  readOnly: boolean;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const marginHealthy = totals.netMarginPct >= 15;

  return (
    <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
      <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-3">
        <Stat label="COGS" value={fmt(totals.cogs)} sub="materials + overhead" />
        <Stat
          label="Net margin"
          value={fmt(totals.netMargin)}
          sub={fmtPct(totals.netMarginPct) + " of revenue"}
          accent={totals.netMargin >= 0 ? "#047857" : "#dc2626"}
          tint={totals.netMargin >= 0 ? "bg-emerald-50" : "bg-red-50"}
        />
        <Stat
          label="Client pays"
          value={fmt(totals.grandTotal)}
          sub={draft.gstOn ? "incl. GST" : "no GST"}
          accent={ACCENT}
          tint="bg-red-50"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
        {/* ── levers ── */}
        <div className="space-y-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Fixed-expense allocation
              </span>
              <Toggle
                on={draft.overheadOn}
                onChange={(v) => !readOnly && onChange({ overheadOn: v })}
                label="Charge overheads to this project"
              />
            </div>
            <div className="flex items-start gap-3">
              <div className="w-24 shrink-0">
                <label className={labelCls} htmlFor="projectDays">
                  Project days
                </label>
                <input
                  id="projectDays"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  value={draft.projectDays}
                  disabled={readOnly}
                  onChange={(e) => onChange({ projectDays: e.target.value })}
                  className={inputCls}
                  placeholder="e.g. 10"
                />
              </div>
              <div className="pt-4 text-xs text-slate-500">
                × {fmt(overhead.perDay)}/day ={" "}
                <b className="tnum text-slate-800">{fmt(totals.overheadCost)}</b>
                <div className="mt-0.5 text-[10px] text-slate-400">
                  from {fmt(overhead.monthly)}/month ÷ {overhead.divisor} working days —{" "}
                  <Link href="/expenses" className="underline decoration-dotted">
                    edit expenses
                  </Link>
                </div>
              </div>
            </div>
            {draft.overheadOn && num(draft.projectDays) === 0 && (
              <p className="mt-2 text-[11px] font-medium text-amber-700">
                No days entered, so this job is carrying none of your rent, wages or EMIs. The
                margin below is flattering.
              </p>
            )}

            {totals.overheadCharge > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-2.5">
                <label className={labelCls} htmlFor="overheadLabel">
                  Shown to the client as
                </label>
                <input
                  id="overheadLabel"
                  value={draft.overheadLabel}
                  disabled={readOnly}
                  onChange={(e) => onChange({ overheadLabel: e.target.value })}
                  className={inputCls}
                  placeholder="Workshop & project management"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  This is a real line on the quotation, priced at{" "}
                  <b className="tnum text-slate-700">{fmt(totals.overheadCharge)}</b> — your{" "}
                  {fmt(totals.overheadCost)} of fixed cost plus the same markup as everything
                  else. Keeping it separate stops it inflating your material rates.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={labelCls} htmlFor="marginPct">
                Markup %
              </label>
              <input
                id="marginPct"
                type="number"
                inputMode="decimal"
                step="any"
                value={draft.marginPct}
                disabled={readOnly}
                onChange={(e) => onChange({ marginPct: e.target.value })}
                className={`${inputCls} font-semibold`}
              />
              <p className="mt-1 text-[10px] text-slate-400">on cost</p>
            </div>
            <div>
              <label className={labelCls} htmlFor="discountPct">
                Discount %
              </label>
              <input
                id="discountPct"
                type="number"
                inputMode="decimal"
                step="any"
                value={draft.discountPct}
                disabled={readOnly}
                onChange={(e) => onChange({ discountPct: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="gstPct">
                GST %
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="gstPct"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={draft.gstPct}
                  disabled={readOnly || !draft.gstOn}
                  onChange={(e) => onChange({ gstPct: e.target.value })}
                  className={inputCls}
                />
                <Toggle
                  on={draft.gstOn}
                  onChange={(v) => !readOnly && onChange({ gstOn: v })}
                  label="Charge GST"
                />
              </div>
            </div>
          </div>

          {!readOnly && (
            <div className="rounded-lg border border-dashed border-slate-300 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Aim for a margin
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Markup and margin are not the same number. Pick the margin you want to keep and
                this sets the markup that gets you there.
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[15, 20, 25, 30, 35].map((target) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => onChange({ marginPct: String(markupForTargetMargin(target)) })}
                    className="rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-accent hover:text-accent"
                  >
                    {target}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── arithmetic ── */}
        <div className="space-y-1 text-sm sm:border-l sm:border-slate-100 sm:pl-4">
          {totals.units.map((u, i) => (
            <Row
              key={u.id}
              k={draft.units[i]?.name ?? `Unit ${i + 1}`}
              v={fmt2(u.costTotal)}
              muted
            />
          ))}
          <div className="border-t border-slate-200 pt-1.5" />
          <Row k="Materials" v={fmt2(totals.materials)} />
          <Row k={`Overheads (${num(draft.projectDays) || 0}d)`} v={fmt2(totals.overheadCost)} />
          <Row k="COGS" v={fmt2(totals.cogs)} strong />
          <Row k={`Markup (${num(draft.marginPct)}%)`} v={`+ ${fmt2(totals.marginAmount)}`} muted />
          {num(draft.discountPct) > 0 && (
            <Row
              k={`Discount (${num(draft.discountPct)}%)`}
              v={`- ${fmt2(totals.discountAmount)}`}
              muted
            />
          )}
          <div className="border-t border-slate-200 pt-1.5" />
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            On the client&apos;s quotation
          </div>
          <Row
            k={`Items (rates × ${totals.clientFactor.toFixed(3)})`}
            v={fmt2(totals.subtotal - totals.overheadCharge)}
            muted
          />
          {totals.overheadCharge > 0 && (
            <Row
              k={draft.overheadLabel || "Workshop & project management"}
              v={fmt2(totals.overheadCharge)}
              muted
            />
          )}
          <Row k="Subtotal" v={fmt2(totals.subtotal)} />
          {draft.gstOn && (
            <Row k={`GST (${num(draft.gstPct)}%)`} v={fmt2(totals.gstAmount)} muted />
          )}
          {totals.roundOff !== 0 && (
            <Row k="Round off" v={fmt2(totals.roundOff)} muted />
          )}
          <div className="flex items-baseline justify-between border-t-2 border-accent pt-1.5">
            <span className="font-semibold text-slate-900">Client pays</span>
            <span className="tnum display text-lg font-bold text-accent">
              {fmt(totals.grandTotal)}
            </span>
          </div>
          <Row
            k="Net margin you keep"
            v={`${fmt(totals.netMargin)} · ${fmtPct(totals.netMarginPct)}`}
            color={totals.netMargin >= 0 ? "#047857" : "#dc2626"}
          />

          {!marginHealthy && totals.subtotal > 0 && (
            <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-800">
              {totals.netMargin < 0
                ? "This job loses money at the current price. Raise the markup or cut the discount."
                : "Under 15% margin leaves very little room for site variations and rework."}
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-slate-100 p-4 pt-3">
        <label className={labelCls} htmlFor="terms">
          Terms &amp; conditions — prints on the client quotation
        </label>
        <textarea
          id="terms"
          rows={4}
          value={draft.terms}
          disabled={readOnly}
          onChange={(e) => onChange({ terms: e.target.value })}
          className={`${inputCls} text-xs leading-relaxed`}
        />
        <label className={`${labelCls} mt-3`} htmlFor="notes">
          Internal notes — never printed
        </label>
        <textarea
          id="notes"
          rows={2}
          value={draft.notes}
          disabled={readOnly}
          onChange={(e) => onChange({ notes: e.target.value })}
          placeholder="Site access, who negotiated, what you agreed verbally…"
          className={`${inputCls} text-xs leading-relaxed`}
        />
      </div>
    </div>
  );
}
