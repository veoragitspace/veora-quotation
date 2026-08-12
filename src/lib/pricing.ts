import { num, round0, round2, round3 } from "./money";
import { AREA_UNIT } from "./units";

/**
 * The pricing engine.
 *
 * ─── How a quotation is built up ───────────────────────────────────────────
 *
 *   materials     Σ (qty × your cost rate) across every line
 *   overhead      projectDays × (monthly fixed expenses ÷ working days)
 *   COGS          materials + overhead
 *   margin        COGS × marginPct        ← marginPct is a MARKUP on cost
 *   discount      (COGS + margin) × discountPct
 *   targetTaxable COGS + margin − discount
 *
 * ─── What the client sees ──────────────────────────────────────────────────
 *
 * The client document never shows your cost or your margin. Line rates are
 * scaled by `clientFactor = (1 + markup) × (1 − discount)` — so a ₹1,250/sqft
 * carcass at 25% markup quotes at ₹1,562.50/sqft. A believable number that a
 * client who knows market rates will not query.
 *
 * Overhead is NOT baked into those rates. It is quoted as its own line —
 * "Workshop & project management" or whatever you call it — carrying the same
 * markup. Burying a large overhead allocation across every rate is what makes
 * a carcass appear to cost ₹3,400/sqft; pulling it out keeps the material
 * rates honest and puts the workshop's time where a client can see it.
 *
 * Both parts are scaled by the same factor, so
 *   materials × f  +  overhead × f  =  (materials + overhead) × f  =  targetTaxable
 * and the split changes only presentation, never the price.
 *
 * ─── Why the document, not the formula, is the source of truth ─────────────
 *
 * Scaled rates get rounded to paise before they are printed. If we quoted
 * `targetTaxable` as the subtotal, the printed lines would not add up to it —
 * a client with a calculator finds that in about a minute, and it makes an
 * otherwise correct quotation look sloppy.
 *
 * So the subtotal is defined as the sum of the rounded line amounts, GST is
 * charged on that, and the realised margin is measured against it. The tiny
 * difference from `targetTaxable` is surfaced as `roundingDelta` on the
 * internal sheet rather than hidden. The document always adds up.
 */

export interface PricingLineInput {
  id: string;
  /** Quantity in the line's own unit of measure. */
  qty: number;
  /** Your cost per unit. Never shown to the client. */
  rate: number;
}

export interface PricingUnitInput {
  id: string;
  lines: PricingLineInput[];
}

export interface PricingInputs {
  units: PricingUnitInput[];
  /** Days this project occupies the workshop. Drives overhead allocation. */
  projectDays: number;
  overheadOn: boolean;
  /** Total fixed expenses per month. */
  overheadMonthly: number;
  /** Working days per month used to spread those expenses. */
  overheadDivisor: number;
  /** Markup applied to COGS, as a percentage. */
  marginPct: number;
  discountPct: number;
  gstOn: boolean;
  gstPct: number;
}

export interface PricedLine {
  id: string;
  /** qty × your cost rate. */
  costAmount: number;
  /** The per-unit rate the client is shown. */
  clientRate: number;
  /** qty × clientRate, rounded. This is what prints. */
  clientAmount: number;
}

export interface PricedUnit {
  id: string;
  costTotal: number;
  clientTotal: number;
  lines: PricedLine[];
}

export interface Totals {
  // cost side
  materials: number;
  overheadMonthly: number;
  overheadPerDay: number;
  overheadCost: number;
  cogs: number;

  // price build-up
  marginAmount: number;
  sellBeforeDiscount: number;
  discountAmount: number;
  /** What the formula says the pre-tax total should be. */
  targetTaxable: number;
  /** (1 + markup) × (1 − discount). Applied to every cost rate. */
  clientFactor: number;

  // the document
  units: PricedUnit[];
  /**
   * The overhead allocation as the client sees it: your overhead cost carrying
   * the same markup as everything else. Zero when overheads are switched off or
   * no project days are entered, in which case it is omitted from the document.
   */
  overheadCharge: number;
  /**
   * Σ of printed line amounts, including the overhead line. The number the
   * client is actually billed.
   */
  subtotal: number;
  gstAmount: number;
  /**
   * Difference between the exact total and the whole rupees actually charged.
   * Printed as a "Round off" line so the document adds up to the last paisa.
   */
  roundOff: number;
  /** Whole rupees. What the client pays. */
  grandTotal: number;

  // outcome
  netMargin: number;
  /** Margin as a share of revenue — what "we made 22% on that job" means. */
  netMarginPct: number;
  /** subtotal − targetTaxable. Normally a few paise. */
  roundingDelta: number;
}

/** Derive a sqft line's quantity from its dimensions. */
export function deriveQty(
  uom: string,
  widthFt: unknown,
  heightFt: unknown,
  nos: unknown,
  fallbackQty: unknown,
): number {
  if (uom !== AREA_UNIT) return round3(num(fallbackQty));
  const w = num(widthFt);
  const h = num(heightFt);
  if (w > 0 && h > 0) {
    const count = num(nos) || 1;
    return round3(w * h * count);
  }
  return round3(num(fallbackQty));
}

export function computeTotals(input: PricingInputs): Totals {
  const overheadMonthly = Math.max(0, num(input.overheadMonthly));
  const divisor = num(input.overheadDivisor) || 30;
  const overheadPerDay = round2(overheadMonthly / divisor);
  const overheadCost = input.overheadOn
    ? round2(Math.max(0, num(input.projectDays)) * overheadPerDay)
    : 0;

  // ── cost side ────────────────────────────────────────────────────────────
  const unitCosts = input.units.map((u) => ({
    id: u.id,
    lines: u.lines.map((l) => ({
      id: l.id,
      qty: num(l.qty),
      rate: num(l.rate),
      costAmount: round2(num(l.qty) * num(l.rate)),
    })),
  }));

  const materials = round2(
    unitCosts.reduce((a, u) => a + u.lines.reduce((b, l) => b + l.costAmount, 0), 0),
  );

  const cogs = round2(materials + overheadCost);
  const marginAmount = round2((cogs * num(input.marginPct)) / 100);
  const sellBeforeDiscount = round2(cogs + marginAmount);
  const discountAmount = round2((sellBeforeDiscount * num(input.discountPct)) / 100);
  const targetTaxable = round2(sellBeforeDiscount - discountAmount);

  // ── scale to client-facing rates ─────────────────────────────────────────
  // Markup and discount only. Overhead is quoted separately below, so it never
  // distorts a material rate. No division here, so no zero-materials edge case.
  const clientFactor =
    (1 + num(input.marginPct) / 100) * (1 - num(input.discountPct) / 100);

  const units: PricedUnit[] = unitCosts.map((u) => {
    const lines: PricedLine[] = u.lines.map((l) => {
      const clientRate = round2(l.rate * clientFactor);
      return {
        id: l.id,
        costAmount: l.costAmount,
        clientRate,
        clientAmount: round2(l.qty * clientRate),
      };
    });
    return {
      id: u.id,
      costTotal: round2(lines.reduce((a, l) => a + l.costAmount, 0)),
      clientTotal: round2(lines.reduce((a, l) => a + l.clientAmount, 0)),
      lines,
    };
  });

  // ── the document ─────────────────────────────────────────────────────────
  const overheadCharge = round2(overheadCost * clientFactor);
  const subtotal = round2(
    units.reduce((a, u) => a + u.clientTotal, 0) + overheadCharge,
  );
  const gstAmount = input.gstOn ? round2((subtotal * num(input.gstPct)) / 100) : 0;

  // Bill whole rupees — nobody pays 38 paise — but show the adjustment rather
  // than letting the printed lines quietly fail to add up to the total.
  const exactTotal = round2(subtotal + gstAmount);
  const grandTotal = round0(exactTotal);
  const roundOff = round2(grandTotal - exactTotal);

  const netMargin = round2(subtotal - cogs);
  const netMarginPct = subtotal > 0 ? round2((netMargin / subtotal) * 100) : 0;

  return {
    materials,
    overheadMonthly,
    overheadPerDay,
    overheadCost,
    cogs,
    marginAmount,
    sellBeforeDiscount,
    discountAmount,
    targetTaxable,
    clientFactor,
    units,
    overheadCharge,
    subtotal,
    gstAmount,
    roundOff,
    grandTotal,
    netMargin,
    netMarginPct,
    roundingDelta: round2(subtotal - targetTaxable),
  };
}

/** 1 → "A", 26 → "Z", 27 → "AA". Revisions read as Rev A, Rev B, … */
export function revisionLabel(version: number): string {
  let n = Math.max(1, Math.floor(num(version)));
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * What price would hit a target margin on revenue? Answers "I need 30% on this
 * job — what do I charge?" without trial-and-error on the markup field.
 */
export function markupForTargetMargin(targetMarginPct: number): number {
  const m = num(targetMarginPct);
  if (m >= 100) return Infinity;
  return round2((m / (100 - m)) * 100);
}
