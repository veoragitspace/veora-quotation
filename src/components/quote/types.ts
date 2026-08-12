import { num } from "@/lib/money";
import { computeTotals, deriveQty, type Totals } from "@/lib/pricing";
import type { Uom } from "@/lib/units";
import type { QuoteRevisionDTO } from "@/server/dto";
import type { RevisionPayload } from "@/server/revisions";

/**
 * The builder's working copy of a revision.
 *
 * Numeric fields are held as strings on purpose. A controlled number input that
 * coerces on every keystroke cannot represent "2." or an empty box mid-edit —
 * it either snaps to 0 or fights the cursor. Strings in, numbers out at the
 * save boundary.
 */

export interface DraftLine {
  id: string;
  catalogItemId: string | null;
  sectionLabel: string;
  name: string;
  attrsText: string;
  note: string;
  uom: Uom;
  w: string;
  h: string;
  nos: string;
  qty: string;
  rate: string;
}

export interface DraftUnit {
  id: string;
  name: string;
  type: string;
  lines: DraftLine[];
}

export interface Draft {
  units: DraftUnit[];
  projectDays: string;
  overheadOn: boolean;
  marginPct: string;
  discountPct: string;
  gstOn: boolean;
  gstPct: string;
  terms: string;
  notes: string;
  overheadLabel: string;
}

const s = (v: number | null | undefined): string =>
  v === null || v === undefined ? "" : String(v);

export function draftFromRevision(revision: QuoteRevisionDTO): Draft {
  return {
    units: revision.units.map((u) => ({
      id: u.id,
      name: u.name,
      type: u.type,
      lines: u.lines.map((l) => ({
        id: l.id,
        catalogItemId: l.catalogItemId,
        sectionLabel: l.sectionLabel,
        name: l.name,
        attrsText: l.attrsText,
        note: l.note,
        uom: l.uom as Uom,
        w: s(l.widthFt),
        h: s(l.heightFt),
        nos: s(l.nos),
        qty: String(l.qty),
        rate: String(l.rate),
      })),
    })),
    projectDays: revision.projectDays ? String(revision.projectDays) : "",
    overheadOn: revision.overheadOn,
    marginPct: String(revision.marginPct),
    discountPct: String(revision.discountPct),
    gstOn: revision.gstOn,
    gstPct: String(revision.gstPct),
    terms: revision.terms,
    notes: revision.notes,
    overheadLabel: revision.overheadLabel,
  };
}

export function draftToPayload(draft: Draft): RevisionPayload {
  return {
    units: draft.units.map((u) => ({
      id: u.id,
      name: u.name.trim() || "Unit",
      type: u.type,
      lines: u.lines.map((l) => ({
        id: l.id,
        catalogItemId: l.catalogItemId,
        sectionLabel: l.sectionLabel,
        name: l.name.trim() || "Item",
        attrsText: l.attrsText,
        note: l.note,
        uom: l.uom,
        widthFt: l.w === "" ? null : num(l.w),
        heightFt: l.h === "" ? null : num(l.h),
        nos: l.nos === "" ? null : num(l.nos),
        qty: lineQty(l),
        rate: num(l.rate),
      })),
    })),
    projectDays: num(draft.projectDays),
    overheadOn: draft.overheadOn,
    marginPct: num(draft.marginPct),
    discountPct: num(draft.discountPct),
    gstOn: draft.gstOn,
    gstPct: num(draft.gstPct),
    terms: draft.terms,
    notes: draft.notes,
    overheadLabel: draft.overheadLabel,
  };
}

/** Quantity for a line: derived from dimensions for sqft, typed otherwise. */
export function lineQty(line: DraftLine): number {
  return deriveQty(line.uom, line.w, line.h, line.nos, line.qty);
}

export function lineAmount(line: DraftLine): number {
  return lineQty(line) * num(line.rate);
}

export function unitTotal(unit: DraftUnit): number {
  return unit.lines.reduce((a, l) => a + lineAmount(l), 0);
}

/**
 * Totals for the live draft. Mirrors what the server will compute on save, so
 * the figures never jump when a save lands.
 */
export function draftTotals(
  draft: Draft,
  overhead: { monthly: number; divisor: number },
): Totals {
  return computeTotals({
    units: draft.units.map((u) => ({
      id: u.id,
      lines: u.lines.map((l) => ({ id: l.id, qty: lineQty(l), rate: num(l.rate) })),
    })),
    projectDays: num(draft.projectDays),
    overheadOn: draft.overheadOn,
    overheadMonthly: overhead.monthly,
    overheadDivisor: overhead.divisor,
    marginPct: num(draft.marginPct),
    discountPct: num(draft.discountPct),
    gstOn: draft.gstOn,
    gstPct: num(draft.gstPct),
  });
}

export function lineCount(draft: Draft): number {
  return draft.units.reduce((a, u) => a + u.lines.length, 0);
}
