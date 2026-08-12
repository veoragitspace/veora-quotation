"use client";

import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { cx } from "@/components/styles";
import { CHECKLIST } from "@/lib/project-types";
import type { SectionDTO } from "@/server/dto";
import type { DraftUnit } from "./types";

/**
 * The thing that stops a kitchen going out costed without edge banding.
 *
 * A row is satisfied when the unit already has a line from that rate section.
 * Optional rows never block; essentials show a running count of what is still
 * missing so the gap is visible before the quotation is sent, not after the
 * job is won at the wrong price.
 */
export function Checklist({
  unit,
  sections,
  onPickSection,
  readOnly = false,
}: {
  unit: DraftUnit;
  sections: SectionDTO[];
  onPickSection: (sectionId: string) => void;
  /** A locked revision cannot gain items, so the Pick shortcuts are hidden. */
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const spec = CHECKLIST[unit.type] ?? [];

  if (spec.length === 0) return null;

  const covered = (sectionNum: string) =>
    unit.lines.some((l) => l.sectionLabel.startsWith(sectionNum));

  const missing = spec.filter((r) => !r.optional && !covered(r.sec));

  return (
    <div className="mb-3 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-accent">
          <ChevronDown
            size={13}
            className={cx("transition-transform", open ? "" : "-rotate-90")}
          />
          {unit.type} build checklist
        </span>
        {missing.length > 0 ? (
          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-accent">
            {missing.length} essential{missing.length === 1 ? "" : "s"} pending
          </span>
        ) : (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            All essentials covered
          </span>
        )}
      </button>

      {open && (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {spec.map((row) => {
            const done = covered(row.sec);
            const section = sections.find((s) => s.num === row.sec);
            return (
              <div key={row.sec + row.label} className="flex items-center gap-2.5 px-3 py-2">
                <span
                  className={cx(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                    done
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : row.optional
                        ? "border-slate-200 text-transparent"
                        : "border-red-300 text-transparent",
                  )}
                >
                  <Check size={12} />
                </span>

                <div className="min-w-0 flex-1">
                  <div
                    className={cx(
                      "text-sm",
                      done ? "text-slate-400 line-through" : "font-medium text-slate-800",
                    )}
                  >
                    {row.label}
                    {row.optional && (
                      <span className="ml-1 text-[10px] font-normal uppercase tracking-wide text-slate-400">
                        optional
                      </span>
                    )}
                  </div>
                  {row.tip && !done && (
                    <div className="text-[11px] text-slate-400">{row.tip}</div>
                  )}
                </div>

                {!done && section && !readOnly && (
                  <button
                    type="button"
                    onClick={() => onPickSection(section.id)}
                    className="shrink-0 rounded-lg border border-accent px-2.5 py-1 text-[11px] font-bold text-accent transition-colors hover:bg-accent hover:text-white"
                  >
                    Pick
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
