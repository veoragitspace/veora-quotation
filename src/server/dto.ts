import "server-only";
import { computeTotals, revisionLabel, type Totals } from "@/lib/pricing";
import type { QuoteStatus } from "@/generated/prisma/enums";

/**
 * The boundary between Prisma rows and everything else.
 *
 * Two jobs. First, Decimal → number, because Prisma's Decimal cannot cross the
 * server/client component boundary — React would throw on serialising it.
 * Second, these are the only shapes the UI ever sees, so a schema change breaks
 * loudly here rather than quietly in a component.
 */

/** Decimal | number | string | null → number. */
export function dec(v: unknown): number {
  if (v === null || v === undefined) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function decOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// ── rate master ────────────────────────────────────────────────────────────

export interface ItemAttrDTO {
  columnId: string;
  label: string;
  value: string;
}

export interface ItemExtraDTO {
  id: string;
  label: string;
  value: string;
}

export interface CatalogItemDTO {
  id: string;
  sectionId: string;
  name: string;
  unit: string;
  rate: number;
  notes: string;
  sortOrder: number;
  attrs: ItemAttrDTO[];
  extras: ItemExtraDTO[];
  /** Pre-joined "Merino · 1mm · Matt" for search and line descriptions. */
  attrsText: string;
}

export interface SectionColumnDTO {
  id: string;
  label: string;
  sortOrder: number;
}

export interface SectionDTO {
  id: string;
  num: string;
  name: string;
  unitDefault: string;
  custom: boolean;
  sortOrder: number;
  columns: SectionColumnDTO[];
  items: CatalogItemDTO[];
}

/**
 * The one-line description that follows an item everywhere: section columns in
 * declared order, then item-only extras as "Label: value".
 */
export function buildAttrsText(attrs: ItemAttrDTO[], extras: ItemExtraDTO[]): string {
  return [
    ...attrs.map((a) => a.value),
    ...extras.map((e) => (e.value ? `${e.label}: ${e.value}` : "")),
  ]
    .filter(Boolean)
    .join(" · ");
}

type SectionRow = {
  id: string;
  num: string;
  name: string;
  unitDefault: string;
  custom: boolean;
  sortOrder: number;
  columns: { id: string; label: string; sortOrder: number }[];
  items: {
    id: string;
    sectionId: string;
    name: string;
    unit: string;
    rate: unknown;
    notes: string;
    sortOrder: number;
    attrs: { columnId: string; value: string }[];
    extras: { id: string; label: string; value: string; sortOrder: number }[];
  }[];
};

export function toSectionDTO(row: SectionRow): SectionDTO {
  const columns = [...row.columns].sort((a, b) => a.sortOrder - b.sortOrder);

  const items = row.items.map((item): CatalogItemDTO => {
    // Ordered by the section's column order, not by insertion, so every item
    // in a section reads the same way.
    const attrs: ItemAttrDTO[] = columns.map((c) => ({
      columnId: c.id,
      label: c.label,
      value: item.attrs.find((a) => a.columnId === c.id)?.value ?? "",
    }));
    const extras: ItemExtraDTO[] = [...item.extras]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((e) => ({ id: e.id, label: e.label, value: e.value }));

    return {
      id: item.id,
      sectionId: item.sectionId,
      name: item.name,
      unit: item.unit,
      rate: dec(item.rate),
      notes: item.notes,
      sortOrder: item.sortOrder,
      attrs,
      extras,
      attrsText: buildAttrsText(attrs, extras),
    };
  });

  return {
    id: row.id,
    num: row.num,
    name: row.name,
    unitDefault: row.unitDefault,
    custom: row.custom,
    sortOrder: row.sortOrder,
    columns: columns.map((c) => ({ id: c.id, label: c.label, sortOrder: c.sortOrder })),
    items,
  };
}

// ── overheads & settings ───────────────────────────────────────────────────

export interface ExpenseDTO {
  id: string;
  name: string;
  amount: number;
  sortOrder: number;
}

export interface OverheadSummary {
  expenses: ExpenseDTO[];
  monthlyTotal: number;
  divisor: number;
  perDay: number;
}

export interface SettingsDTO {
  companyName: string;
  addressLine: string;
  city: string;
  phone: string;
  email: string;
  gstin: string;
  website: string;
  logoDataUrl: string | null;
  quotePrefix: string;
  defaultMargin: number;
  defaultGstPct: number;
  defaultValidity: number;
  defaultTerms: string;
  overheadDivisor: number;
  overheadLabel: string;
}

// ── clients ────────────────────────────────────────────────────────────────

export interface ClientDTO {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

// ── quotes ─────────────────────────────────────────────────────────────────

export interface QuoteLineDTO {
  id: string;
  catalogItemId: string | null;
  sectionLabel: string;
  name: string;
  attrsText: string;
  note: string;
  uom: string;
  widthFt: number | null;
  heightFt: number | null;
  nos: number | null;
  qty: number;
  rate: number;
  amount: number;
  sortOrder: number;
}

export interface QuoteUnitDTO {
  id: string;
  name: string;
  type: string;
  sortOrder: number;
  lines: QuoteLineDTO[];
}

export interface RevisionSummaryDTO {
  id: string;
  version: number;
  label: string;
  locked: boolean;
  sentAt: string | null;
  createdAt: string;
  grandTotal: number;
  netMargin: number;
}

export interface QuoteRevisionDTO {
  id: string;
  quoteId: string;
  version: number;
  label: string;
  locked: boolean;
  sentAt: string | null;

  projectDays: number;
  overheadOn: boolean;
  marginPct: number;
  discountPct: number;
  gstOn: boolean;
  gstPct: number;
  terms: string;
  validUntil: string | null;
  notes: string;

  overheadMonthly: number;
  overheadDivisor: number;
  overheadPerDay: number;
  /** What the overhead line is called on this quotation's document. */
  overheadLabel: string;

  units: QuoteUnitDTO[];
  /** Recomputed from `units` on read — never trusted from the stored columns. */
  totals: Totals;
}

export interface QuoteDTO {
  id: string;
  qno: string | null;
  status: QuoteStatus;
  projectType: string;
  site: string;
  issuedOn: string;
  client: ClientDTO | null;
  currentRevisionId: string | null;
  acceptedRevisionId: string | null;
  sentAt: string | null;
  decidedAt: string | null;
  updatedAt: string;
  revisions: RevisionSummaryDTO[];
}

/** A quote plus one fully-loaded revision — what the builder and PDF need. */
export interface QuoteWithRevisionDTO {
  quote: QuoteDTO;
  revision: QuoteRevisionDTO;
}

type LineRow = {
  id: string;
  catalogItemId: string | null;
  sectionLabel: string;
  name: string;
  attrsText: string;
  note: string;
  uom: string;
  widthFt: unknown;
  heightFt: unknown;
  nos: unknown;
  qty: unknown;
  rate: unknown;
  amount: unknown;
  sortOrder: number;
};

type UnitRow = {
  id: string;
  name: string;
  type: string;
  sortOrder: number;
  lines: LineRow[];
};

type RevisionRow = {
  id: string;
  quoteId: string;
  version: number;
  lockedAt: Date | null;
  sentAt: Date | null;
  projectDays: unknown;
  overheadOn: boolean;
  marginPct: unknown;
  discountPct: unknown;
  gstOn: boolean;
  gstPct: unknown;
  terms: string;
  validUntil: Date | null;
  notes: string;
  overheadMonthly: unknown;
  overheadDivisor: unknown;
  overheadPerDay: unknown;
  overheadLabel: string;
  units: UnitRow[];
};

function toLineDTO(l: LineRow): QuoteLineDTO {
  return {
    id: l.id,
    catalogItemId: l.catalogItemId,
    sectionLabel: l.sectionLabel,
    name: l.name,
    attrsText: l.attrsText,
    note: l.note,
    uom: l.uom,
    widthFt: decOrNull(l.widthFt),
    heightFt: decOrNull(l.heightFt),
    nos: decOrNull(l.nos),
    qty: dec(l.qty),
    rate: dec(l.rate),
    amount: dec(l.amount),
    sortOrder: l.sortOrder,
  };
}

export function toRevisionDTO(row: RevisionRow): QuoteRevisionDTO {
  const units: QuoteUnitDTO[] = [...row.units]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((u) => ({
      id: u.id,
      name: u.name,
      type: u.type,
      sortOrder: u.sortOrder,
      lines: [...u.lines].sort((a, b) => a.sortOrder - b.sortOrder).map(toLineDTO),
    }));

  // Totals are always recomputed from the lines rather than read back from the
  // stored columns. Those columns exist so the dashboard can aggregate without
  // loading every line; they are a cache, and this is the source of truth.
  const totals = computeTotals({
    units: units.map((u) => ({
      id: u.id,
      lines: u.lines.map((l) => ({ id: l.id, qty: l.qty, rate: l.rate })),
    })),
    projectDays: dec(row.projectDays),
    overheadOn: row.overheadOn,
    overheadMonthly: dec(row.overheadMonthly),
    overheadDivisor: dec(row.overheadDivisor),
    marginPct: dec(row.marginPct),
    discountPct: dec(row.discountPct),
    gstOn: row.gstOn,
    gstPct: dec(row.gstPct),
  });

  return {
    id: row.id,
    quoteId: row.quoteId,
    version: row.version,
    label: revisionLabel(row.version),
    locked: row.lockedAt !== null,
    sentAt: row.sentAt?.toISOString() ?? null,
    projectDays: dec(row.projectDays),
    overheadOn: row.overheadOn,
    marginPct: dec(row.marginPct),
    discountPct: dec(row.discountPct),
    gstOn: row.gstOn,
    gstPct: dec(row.gstPct),
    terms: row.terms,
    validUntil: row.validUntil?.toISOString() ?? null,
    notes: row.notes,
    overheadMonthly: dec(row.overheadMonthly),
    overheadDivisor: dec(row.overheadDivisor),
    overheadPerDay: dec(row.overheadPerDay),
    overheadLabel: row.overheadLabel,
    units,
    totals,
  };
}

type QuoteRow = {
  id: string;
  qno: string | null;
  status: QuoteStatus;
  projectType: string;
  site: string;
  issuedOn: Date;
  clientId: string | null;
  client: {
    id: string;
    name: string;
    phone: string;
    email: string;
    address: string;
    notes: string;
  } | null;
  currentRevisionId: string | null;
  acceptedRevisionId: string | null;
  sentAt: Date | null;
  decidedAt: Date | null;
  updatedAt: Date;
  revisions: {
    id: string;
    version: number;
    lockedAt: Date | null;
    sentAt: Date | null;
    createdAt: Date;
    grandTotal: unknown;
    netMargin: unknown;
  }[];
};

export function toQuoteDTO(row: QuoteRow): QuoteDTO {
  return {
    id: row.id,
    qno: row.qno,
    status: row.status,
    projectType: row.projectType,
    site: row.site,
    issuedOn: row.issuedOn.toISOString(),
    client: row.client
      ? {
          id: row.client.id,
          name: row.client.name,
          phone: row.client.phone,
          email: row.client.email,
          address: row.client.address,
          notes: row.client.notes,
        }
      : null,
    currentRevisionId: row.currentRevisionId,
    acceptedRevisionId: row.acceptedRevisionId,
    sentAt: row.sentAt?.toISOString() ?? null,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    revisions: [...row.revisions]
      .sort((a, b) => b.version - a.version)
      .map((r) => ({
        id: r.id,
        version: r.version,
        label: revisionLabel(r.version),
        locked: r.lockedAt !== null,
        sentAt: r.sentAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        grandTotal: dec(r.grandTotal),
        netMargin: dec(r.netMargin),
      })),
  };
}
