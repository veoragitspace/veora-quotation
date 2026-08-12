"use client";

import { Download, Printer, X } from "lucide-react";
import { useState } from "react";
import { Row } from "@/components/ui";
import { cx } from "@/components/styles";
import { amountInWords, fmt, fmt2, fmtPct, num } from "@/lib/money";
import type { Totals } from "@/lib/pricing";
import { unitHeading } from "@/lib/project-types";
import type { SettingsDTO } from "@/server/dto";
import { lineQty, type Draft } from "./types";

export type PreviewMode = "client" | "summary" | "internal";

const MODES: { id: PreviewMode; label: string; hint: string }[] = [
  { id: "client", label: "Client copy", hint: "Itemised, at client-facing rates" },
  { id: "summary", label: "Summary", hint: "One line per unit — no itemisation" },
  { id: "internal", label: "Internal", hint: "Your true costs and margin. Never send this." },
];

/**
 * The document, on screen.
 *
 * Client and Summary show rates scaled by the pricing engine's client factor —
 * the cost rate never appears. Internal is the opposite: true costs, the full
 * build-up, and a warning across the footer so it does not get emailed by
 * accident.
 *
 * Every figure here is rendered to paise, matching the PDF exactly. Showing a
 * unit total as whole rupees next to a subtotal carrying paise makes the
 * on-screen document fail to add up even though the maths is right — and this
 * is the copy people check before they send.
 */
export function QuotePreview({
  open,
  onClose,
  quote,
  settings,
  draft,
  totals,
  pdfHref,
}: {
  open: boolean;
  onClose: () => void;
  quote: {
    qno: string | null;
    revisionLabel: string;
    revisionCount: number;
    clientName: string;
    clientPhone: string;
    clientAddress: string;
    site: string;
    projectType: string;
    issuedOn: string;
    validUntil: string | null;
  };
  settings: SettingsDTO;
  draft: Draft;
  totals: Totals;
  pdfHref: (mode: PreviewMode) => string;
}) {
  const [mode, setMode] = useState<PreviewMode>("client");
  if (!open) return null;

  const internal = mode === "internal";
  const dateStr = new Date(quote.issuedOn).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quotation preview"
    >
      <div className="mx-auto max-w-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="no-print mb-2 flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-lg border border-slate-500">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.hint}
                onClick={() => setMode(m.id)}
                className={cx(
                  "px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wide transition-colors",
                  mode === m.id ? "bg-white text-slate-900" : "bg-slate-800 text-slate-300",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="mr-auto" />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
          >
            <Printer size={13} /> Print
          </button>
          <a
            href={pdfHref(mode)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white"
          >
            <Download size={13} /> Download PDF
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-lg bg-white/20 p-1.5 text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="print-sheet rounded-lg bg-white p-5 shadow-2xl sm:p-8">
          {/* letterhead */}
          <div className="flex items-start justify-between gap-4 border-b-4 border-double border-accent pb-3">
            <div className="min-w-0">
              {settings.companyName && (
                <div className="display text-xl font-semibold text-slate-900">
                  {settings.companyName}
                </div>
              )}
              <div className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
                {[settings.addressLine, settings.city].filter(Boolean).join(", ")}
                {settings.phone && <> · {settings.phone}</>}
                {settings.email && <> · {settings.email}</>}
                {settings.gstin && (
                  <>
                    <br />
                    GSTIN: {settings.gstin}
                  </>
                )}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[11px] font-bold uppercase tracking-widest text-accent">
                {internal ? "Internal costing" : "Quotation"}
              </div>
              <div className="tnum text-sm font-bold text-slate-900">{quote.qno ?? "Draft"}</div>
              {quote.revisionCount > 1 && (
                <div className="text-[10px] text-slate-500">Revision {quote.revisionLabel}</div>
              )}
            </div>
          </div>

          <div className="my-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600 sm:grid-cols-3">
            <div>
              <b className="text-slate-900">Client:</b> {quote.clientName || "—"}
            </div>
            <div>
              <b className="text-slate-900">Phone:</b> {quote.clientPhone || "—"}
            </div>
            <div>
              <b className="text-slate-900">Date:</b> {dateStr}
            </div>
            <div>
              <b className="text-slate-900">Project:</b> {quote.projectType || "—"}
            </div>
            <div className="col-span-2">
              <b className="text-slate-900">Site:</b> {quote.site || "—"}
            </div>
          </div>

          {/* body */}
          {mode === "summary" ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-wide text-slate-500">
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Unit</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {draft.units.map((u, i) => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="tnum py-2.5 pr-2 text-slate-400">{i + 1}</td>
                    <td className="py-2.5 pr-2 font-medium text-slate-900">
                      {unitHeading(u.type, u.name)}
                    </td>
                    <td className="tnum py-2.5 text-right font-semibold">
                      {fmt2(totals.units[i]?.clientTotal ?? 0)}
                    </td>
                  </tr>
                ))}
                {totals.overheadCharge > 0 && (
                  <tr className="border-b border-slate-100">
                    <td className="tnum py-2.5 pr-2 text-slate-400">
                      {draft.units.length + 1}
                    </td>
                    <td className="py-2.5 pr-2 font-medium text-slate-900">
                      {draft.overheadLabel}
                    </td>
                    <td className="tnum py-2.5 text-right font-semibold">
                      {fmt2(totals.overheadCharge)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            draft.units.map((u, ui) => {
              const priced = totals.units[ui];
              return (
                <div key={u.id} className="print-keep mb-4">
                  <div className="flex items-center justify-between border-l-4 border-accent bg-slate-100 px-2.5 py-1.5 text-sm font-bold text-slate-900">
                    <span>{unitHeading(u.type, u.name)}</span>
                    <span className="tnum">
                      {fmt2(internal ? (priced?.costTotal ?? 0) : (priced?.clientTotal ?? 0))}
                    </span>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-left text-[10px] uppercase tracking-wide text-slate-500">
                        <th className="py-1.5 pr-2">#</th>
                        <th className="py-1.5 pr-2">Description</th>
                        <th className="py-1.5 pr-2 text-right">Qty</th>
                        <th className="py-1.5 pr-2 text-right">Rate</th>
                        <th className="py-1.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {u.lines.map((l, i) => {
                        const pl = priced?.lines[i];
                        const rate = internal ? num(l.rate) : (pl?.clientRate ?? 0);
                        const amount = internal
                          ? (pl?.costAmount ?? 0)
                          : (pl?.clientAmount ?? 0);
                        return (
                          <tr key={l.id} className="border-b border-slate-100 align-top">
                            <td className="tnum py-1.5 pr-2 text-slate-400">{i + 1}</td>
                            <td className="py-1.5 pr-2">
                              <div className="font-semibold text-slate-900">{l.name}</div>
                              {(l.attrsText || l.note || internal) && (
                                <div className="text-slate-500">
                                  {[internal ? l.sectionLabel : "", l.attrsText, l.note]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </div>
                              )}
                              {l.uom === "sqft" && l.w && l.h && (
                                <div className="text-slate-400">
                                  {l.w}′ × {l.h}′ × {l.nos || 1} nos
                                </div>
                              )}
                            </td>
                            <td className="tnum whitespace-nowrap py-1.5 pr-2 text-right">
                              {lineQty(l)} {l.uom}
                            </td>
                            <td className="tnum py-1.5 pr-2 text-right">{fmt2(rate)}</td>
                            <td className="tnum py-1.5 text-right font-semibold">{fmt2(amount)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })
          )}

          {/* the overhead allocation, quoted as its own line rather than
              buried inside every material rate */}
          {mode !== "summary" && totals.overheadCharge > 0 && (
            <div className="print-keep mb-4">
              <div className="flex items-center justify-between border-l-4 border-accent bg-slate-100 px-2.5 py-1.5 text-sm font-bold text-slate-900">
                <span>{internal ? `${draft.overheadLabel} (overhead recovery)` : draft.overheadLabel}</span>
                <span className="tnum">
                  {fmt2(internal ? totals.overheadCost : totals.overheadCharge)}
                </span>
              </div>
              {internal && (
                <div className="px-2.5 py-1 text-[11px] text-slate-500">
                  {num(draft.projectDays) || 0} days × {fmt(totals.overheadPerDay)}/day of fixed
                  cost, quoted to the client at {fmt(totals.overheadCharge)}
                </div>
              )}
            </div>
          )}

          {/* totals */}
          <div className="print-keep ml-auto mt-4 w-full max-w-[300px] space-y-1 text-xs">
            {!internal ? (
              <>
                <Row k="Subtotal" v={fmt2(totals.subtotal)} />
                {draft.gstOn && (
                  <Row k={`GST (${num(draft.gstPct)}%)`} v={fmt2(totals.gstAmount)} muted />
                )}
                {totals.roundOff !== 0 && (
                  <Row k="Round off" v={fmt2(totals.roundOff)} muted />
                )}
                <div className="flex justify-between border-t-2 border-accent pt-1.5 text-sm font-bold text-slate-900">
                  <span>Grand total</span>
                  <span className="tnum">{fmt(totals.grandTotal)}</span>
                </div>
              </>
            ) : (
              <>
                <Row k="Materials" v={fmt2(totals.materials)} />
                <Row
                  k={`Overheads (${num(draft.projectDays) || 0}d × ${fmt(totals.overheadPerDay)})`}
                  v={fmt2(totals.overheadCost)}
                />
                <Row k="…quoted to client as" v={fmt2(totals.overheadCharge)} muted />
                <Row k="COGS" v={fmt2(totals.cogs)} strong />
                <Row k={`Markup (${num(draft.marginPct)}%)`} v={`+ ${fmt2(totals.marginAmount)}`} muted />
                {num(draft.discountPct) > 0 && (
                  <Row
                    k={`Discount (${num(draft.discountPct)}%)`}
                    v={`- ${fmt2(totals.discountAmount)}`}
                    muted
                  />
                )}
                <Row k="Client subtotal" v={fmt2(totals.subtotal)} />
                {draft.gstOn && (
                  <Row k={`GST (${num(draft.gstPct)}%)`} v={fmt2(totals.gstAmount)} muted />
                )}
                {totals.roundOff !== 0 && (
                  <Row k="Round off" v={fmt2(totals.roundOff)} muted />
                )}
                <div className="flex justify-between border-t-2 border-accent pt-1.5 text-sm font-bold text-slate-900">
                  <span>Grand total</span>
                  <span className="tnum">{fmt(totals.grandTotal)}</span>
                </div>
                <Row
                  k="Net margin earned"
                  v={`${fmt(totals.netMargin)} · ${fmtPct(totals.netMarginPct)}`}
                  color={totals.netMargin >= 0 ? "#047857" : "#dc2626"}
                />
                {Math.abs(totals.roundingDelta) >= 0.01 && (
                  <Row k="Rounding on printed lines" v={fmt2(totals.roundingDelta)} muted />
                )}
              </>
            )}
          </div>

          {!internal && (
            <>
              <p className="mt-3 text-[11px] text-slate-600">
                <b className="text-slate-900">In words:</b> {amountInWords(totals.grandTotal)}
              </p>
              {quote.validUntil && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Valid until{" "}
                  {new Date(quote.validUntil).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  .
                </p>
              )}
              {draft.terms && (
                <div className="mt-4 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                  <b className="text-slate-900">Terms &amp; conditions</b>
                  {"\n"}
                  {draft.terms}
                </div>
              )}
            </>
          )}

          <div className="mt-4 text-center text-[10px] uppercase tracking-widest text-slate-400">
            {internal
              ? "— Internal document · do not share with the client —"
              : "— We look forward to building this for you —"}
          </div>
        </div>
      </div>
    </div>
  );
}
