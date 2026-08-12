"use client";

import { Copy } from "lucide-react";
import { ConfirmDelete } from "@/components/ui";
import { inputCls, labelCls } from "@/components/styles";
import { fmt } from "@/lib/money";
import { AREA_UNIT, UNITS, type Uom } from "@/lib/units";
import { lineAmount, lineQty, type DraftLine } from "./types";

/** One priced row. sqft lines get dimension boxes; everything else a bare qty. */
export function LineCard({
  line,
  index,
  readOnly,
  onChange,
  onDuplicate,
  onDelete,
}: {
  line: DraftLine;
  index: number;
  readOnly: boolean;
  onChange: (patch: Partial<DraftLine>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const isArea = line.uom === AREA_UNIT;
  const derived = isArea && line.w !== "" && line.h !== "";

  return (
    <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-accent">
            {index + 1}
            {line.sectionLabel ? ` · ${line.sectionLabel}` : ""}
          </div>
          {readOnly ? (
            <div className="text-sm font-semibold text-slate-900">{line.name}</div>
          ) : (
            <input
              value={line.name}
              onChange={(e) => onChange({ name: e.target.value })}
              aria-label="Line description"
              className="w-full rounded border-0 bg-transparent p-0 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-0"
            />
          )}
          {line.attrsText && <div className="text-xs text-slate-500">{line.attrsText}</div>}
        </div>

        {!readOnly && (
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={onDuplicate}
              title="Duplicate this line"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-accent"
            >
              <Copy size={14} />
            </button>
            <ConfirmDelete onConfirm={onDelete} label="Remove this line" />
          </div>
        )}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {isArea && (
          <>
            <div>
              <label className={labelCls}>W (ft)</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={line.w}
                disabled={readOnly}
                onChange={(e) => onChange({ w: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>H (ft)</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={line.h}
                disabled={readOnly}
                onChange={(e) => onChange({ h: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Nos</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={line.nos}
                disabled={readOnly}
                onChange={(e) => onChange({ nos: e.target.value })}
                className={inputCls}
                placeholder="1"
              />
            </div>
          </>
        )}

        <div>
          <label className={labelCls}>Qty</label>
          {derived ? (
            // Derived from W × H × Nos — showing it as an editable box would
            // invite an edit that the next keystroke silently overwrites.
            <div
              className="tnum rounded-lg bg-slate-100 px-2.5 py-1.5 text-sm font-semibold text-slate-700"
              title="Calculated from width × height × nos"
            >
              {lineQty(line)}
            </div>
          ) : (
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={line.qty}
              disabled={readOnly}
              onChange={(e) => onChange({ qty: e.target.value })}
              className={`${inputCls} font-semibold`}
            />
          )}
        </div>

        <div>
          <label className={labelCls}>Unit</label>
          <select
            value={line.uom}
            disabled={readOnly}
            onChange={(e) => onChange({ uom: e.target.value as Uom })}
            className={inputCls}
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Cost rate</label>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            value={line.rate}
            disabled={readOnly}
            onChange={(e) => onChange({ rate: e.target.value })}
            className={inputCls}
          />
        </div>

        <div className="flex flex-col justify-end">
          <label className={labelCls}>Cost</label>
          <div className="tnum rounded-lg bg-slate-100 px-2.5 py-1.5 text-right text-sm font-bold text-slate-900">
            {fmt(lineAmount(line))}
          </div>
        </div>
      </div>

      {!readOnly ? (
        <input
          value={line.note}
          onChange={(e) => onChange({ note: e.target.value })}
          placeholder="Line note — prints on the client quotation (optional)"
          className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 placeholder-slate-400 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/30"
        />
      ) : (
        line.note && <div className="mt-2 text-xs text-slate-500">{line.note}</div>
      )}
    </div>
  );
}
