import "server-only";
import { z } from "zod";
import { round2 } from "@/lib/money";
import { computeTotals, deriveQty, type Totals } from "@/lib/pricing";
import { UNITS } from "@/lib/units";
import type { Prisma } from "@/generated/prisma/client";

/**
 * The revision write path, kept out of the "use server" module so it can be
 * imported and tested directly. Server actions are HTTP endpoints; this is the
 * logic they call.
 */

const idSchema = z.string().min(1).max(64);

export const lineSchema = z.object({
  id: idSchema,
  catalogItemId: idSchema.nullable().default(null),
  sectionLabel: z.string().max(160).default(""),
  name: z.string().trim().min(1, "A line needs a description.").max(300),
  attrsText: z.string().max(600).default(""),
  note: z.string().max(600).default(""),
  uom: z.enum(UNITS),
  widthFt: z.number().min(0).max(10_000).nullable().default(null),
  heightFt: z.number().min(0).max(10_000).nullable().default(null),
  nos: z.number().min(0).max(100_000).nullable().default(null),
  qty: z.number().min(0, "Quantity cannot be negative.").max(1_000_000),
  rate: z.number().min(0, "A rate cannot be negative.").max(99_999_999),
});

export const unitSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1, "Name this unit.").max(160),
  type: z.string().max(60).default("Other"),
  lines: z.array(lineSchema).max(400, "That is more lines than one unit should hold."),
});

export const revisionPayloadSchema = z.object({
  units: z.array(unitSchema).max(100, "That is more units than one quotation should hold."),
  projectDays: z.number().min(0, "Days cannot be negative.").max(3650).default(0),
  overheadOn: z.boolean().default(true),
  marginPct: z.number().min(-100).max(1000, "That markup is out of range.").default(25),
  discountPct: z.number().min(0).max(100, "A discount cannot exceed 100%.").default(0),
  gstOn: z.boolean().default(true),
  gstPct: z.number().min(0).max(100).default(18),
  terms: z.string().max(8000).default(""),
  notes: z.string().max(4000).default(""),
  overheadLabel: z
    .string()
    .trim()
    .max(120)
    .default("Workshop & project management")
    // An empty label would print a bare amount with nothing naming it.
    .transform((v) => v || "Workshop & project management"),
});

export type RevisionPayload = z.input<typeof revisionPayloadSchema>;
export type ParsedRevisionPayload = z.output<typeof revisionPayloadSchema>;

export interface OverheadSnapshot {
  monthly: number;
  divisor: number;
}

/**
 * Replace a revision's contents and recompute everything.
 *
 * The units are rewritten wholesale rather than diffed. With a few dozen lines
 * that is cheaper than reconciling, and it removes a whole category of bug
 * where the browser's idea of what changed disagrees with the database's.
 */
export async function persistRevision(
  tx: Prisma.TransactionClient,
  revisionId: string,
  payload: ParsedRevisionPayload,
  overhead: OverheadSnapshot,
): Promise<Totals> {
  // Derived quantities are recomputed server-side. A sqft line's quantity is a
  // function of its dimensions; accepting the browser's number would let a
  // stale field decide what a client pays.
  const units = payload.units.map((u, unitIndex) => ({
    ...u,
    sortOrder: unitIndex,
    lines: u.lines.map((l, lineIndex) => {
      const qty = deriveQty(l.uom, l.widthFt, l.heightFt, l.nos, l.qty);
      return { ...l, sortOrder: lineIndex, qty, amount: round2(qty * l.rate) };
    }),
  }));

  const perDay = round2(overhead.monthly / (overhead.divisor || 30));
  const totals = computeTotals({
    units: units.map((u) => ({
      id: u.id,
      lines: u.lines.map((l) => ({ id: l.id, qty: l.qty, rate: l.rate })),
    })),
    projectDays: payload.projectDays,
    overheadOn: payload.overheadOn,
    overheadMonthly: overhead.monthly,
    overheadDivisor: overhead.divisor,
    marginPct: payload.marginPct,
    discountPct: payload.discountPct,
    gstOn: payload.gstOn,
    gstPct: payload.gstPct,
  });

  await tx.quoteUnit.deleteMany({ where: { revisionId } });

  for (const u of units) {
    await tx.quoteUnit.create({
      data: { id: u.id, revisionId, name: u.name, type: u.type, sortOrder: u.sortOrder },
    });
    if (u.lines.length > 0) {
      await tx.quoteLine.createMany({
        data: u.lines.map((l) => ({
          id: l.id,
          unitId: u.id,
          catalogItemId: l.catalogItemId,
          sectionLabel: l.sectionLabel,
          name: l.name,
          attrsText: l.attrsText,
          note: l.note,
          uom: l.uom,
          widthFt: l.widthFt,
          heightFt: l.heightFt,
          nos: l.nos,
          qty: l.qty,
          rate: l.rate,
          amount: l.amount,
          sortOrder: l.sortOrder,
        })),
      });
    }
  }

  await tx.quoteRevision.update({
    where: { id: revisionId },
    data: {
      projectDays: payload.projectDays,
      overheadOn: payload.overheadOn,
      marginPct: payload.marginPct,
      discountPct: payload.discountPct,
      gstOn: payload.gstOn,
      gstPct: payload.gstPct,
      terms: payload.terms,
      notes: payload.notes,
      overheadLabel: payload.overheadLabel,
      overheadMonthly: overhead.monthly,
      overheadDivisor: overhead.divisor,
      overheadPerDay: perDay,
      materialsCost: totals.materials,
      overheadCost: totals.overheadCost,
      cogs: totals.cogs,
      marginAmount: totals.marginAmount,
      discountAmount: totals.discountAmount,
      taxableAmount: totals.subtotal,
      gstAmount: totals.gstAmount,
      grandTotal: totals.grandTotal,
      netMargin: totals.netMargin,
    },
  });

  return totals;
}

/** QT-2026-001. The counter is per year and incremented atomically. */
export async function nextQuoteNumber(
  tx: Prisma.TransactionClient,
  prefix: string,
  year = new Date().getFullYear(),
): Promise<string> {
  const counter = await tx.counter.upsert({
    where: { scope: `quote:${year}` },
    create: { scope: `quote:${year}`, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix || "QT"}-${year}-${String(counter.value).padStart(3, "0")}`;
}
