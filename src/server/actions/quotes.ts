"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { round2 } from "@/lib/money";
import { PROJECT_TYPE_IDS } from "@/lib/project-types";
import { db } from "../db";
import { getOverheads, getSettings } from "../queries";
import {
  nextQuoteNumber,
  persistRevision,
  revisionPayloadSchema,
  type RevisionPayload,
} from "../revisions";
import { fail, guarded, ok, type ActionResult } from "./helpers";
import { QuoteStatus } from "@/generated/prisma/enums";

const idSchema = z.string().min(1).max(64);

/**
 * Quotation lifecycle.
 *
 * ── The revision rule ──────────────────────────────────────────────────────
 * A revision is editable until it is sent. Sending locks it permanently. To
 * change a sent quotation you create the next revision, which starts as a copy
 * — so what the client saw in Rev A stays exactly as it was, forever.
 *
 * Every write goes through `persistRevision`, which recomputes quantities,
 * amounts and totals server-side. The browser is never trusted with arithmetic
 * that decides what a client gets billed.
 */

function touch(quoteId?: string) {
  revalidatePath("/");
  revalidatePath("/quotes");
  if (quoteId) revalidatePath(`/quotes/${quoteId}`);
}

// ── create ─────────────────────────────────────────────────────────────────

export async function createQuoteAction(input: {
  projectType: string;
  firstUnitName: string;
  clientId?: string | null;
  site?: string;
}): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const data = z
      .object({
        projectType: z.string().max(60).default("Other"),
        firstUnitName: z.string().trim().min(1).max(160),
        clientId: idSchema.nullable().optional(),
        site: z.string().trim().max(300).default(""),
      })
      .parse(input);

    const [settings, overheads] = await Promise.all([getSettings(), getOverheads()]);

    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + settings.defaultValidity);

    const quoteId = await db.$transaction(async (tx) => {
      const qno = await nextQuoteNumber(tx, settings.quotePrefix);

      const quote = await tx.quote.create({
        data: {
          qno,
          projectType: data.projectType,
          site: data.site,
          clientId: data.clientId ?? null,
          status: QuoteStatus.DRAFT,
        },
      });

      const revision = await tx.quoteRevision.create({
        data: {
          quoteId: quote.id,
          version: 1,
          marginPct: settings.defaultMargin,
          gstPct: settings.defaultGstPct,
          gstOn: settings.defaultGstPct > 0,
          terms: settings.defaultTerms,
          validUntil,
          overheadMonthly: overheads.monthlyTotal,
          overheadDivisor: overheads.divisor,
          overheadPerDay: round2(overheads.perDay),
          overheadLabel: settings.overheadLabel,
        },
      });

      await tx.quoteUnit.create({
        data: {
          revisionId: revision.id,
          name: data.firstUnitName,
          type: PROJECT_TYPE_IDS.includes(data.projectType) ? data.projectType : "Other",
          sortOrder: 0,
        },
      });

      await tx.quote.update({
        where: { id: quote.id },
        data: { currentRevisionId: revision.id },
      });

      return quote.id;
    });

    touch(quoteId);
    return ok({ id: quoteId });
  });
}

// ── edit ───────────────────────────────────────────────────────────────────

export async function updateQuoteMetaAction(input: {
  id: string;
  projectType?: string;
  site?: string;
  clientId?: string | null;
  issuedOn?: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({
        id: idSchema,
        projectType: z.string().max(60).optional(),
        site: z.string().trim().max(300).optional(),
        clientId: idSchema.nullable().optional(),
        issuedOn: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
      })
      .parse(input);

    await db.quote.update({
      where: { id: data.id },
      data: {
        ...(data.projectType !== undefined ? { projectType: data.projectType } : {}),
        ...(data.site !== undefined ? { site: data.site } : {}),
        ...(data.clientId !== undefined ? { clientId: data.clientId } : {}),
        ...(data.issuedOn !== undefined ? { issuedOn: new Date(data.issuedOn) } : {}),
      },
    });

    touch(data.id);
    return ok();
  });
}

/** The autosave. Rejected outright once the revision is locked. */
export async function saveRevisionAction(
  revisionId: string,
  payload: RevisionPayload,
): Promise<ActionResult<{ grandTotal: number; netMargin: number; savedAt: string }>> {
  return guarded(async () => {
    const parsed = revisionPayloadSchema.parse(payload);

    const revision = await db.quoteRevision.findUnique({
      where: { id: revisionId },
      select: { id: true, quoteId: true, lockedAt: true },
    });
    if (!revision) return fail("That revision no longer exists.");
    if (revision.lockedAt) {
      return fail("This revision was already sent and cannot be edited. Create a new revision.");
    }

    // A draft tracks your current expense sheet; sending freezes it.
    const overheads = await getOverheads();

    const totals = await db.$transaction(
      (tx) =>
        persistRevision(tx, revisionId, parsed, {
          monthly: overheads.monthlyTotal,
          divisor: overheads.divisor,
        }),
      { timeout: 20_000 },
    );

    touch(revision.quoteId);
    return ok({
      grandTotal: totals.grandTotal,
      netMargin: totals.netMargin,
      savedAt: new Date().toISOString(),
    });
  });
}

// ── lifecycle ──────────────────────────────────────────────────────────────

/** Lock the current revision and mark the quotation as sent. */
export async function sendQuoteAction(quoteId: string): Promise<ActionResult> {
  return guarded(async () => {
    const quote = await db.quote.findUnique({
      where: { id: quoteId },
      include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
    });
    if (!quote) return fail("That quotation no longer exists.");

    const current = quote.revisions[0];
    if (!current) return fail("This quotation has no revision to send.");
    if (!quote.clientId) return fail("Add a client before sending this quotation.");

    const unitCount = await db.quoteUnit.count({ where: { revisionId: current.id } });
    if (unitCount === 0) return fail("Add at least one unit before sending.");

    const lineCount = await db.quoteLine.count({
      where: { unitRef: { revisionId: current.id } },
    });
    if (lineCount === 0) return fail("This quotation has no priced items yet.");

    const now = new Date();
    await db.$transaction([
      db.quoteRevision.update({
        where: { id: current.id },
        data: { lockedAt: now, sentAt: now },
      }),
      db.quote.update({
        where: { id: quoteId },
        data: {
          status: QuoteStatus.SENT,
          sentAt: quote.sentAt ?? now,
          currentRevisionId: current.id,
        },
      }),
    ]);

    touch(quoteId);
    return ok();
  });
}

export async function setQuoteStatusAction(
  quoteId: string,
  status: "ACCEPTED" | "REJECTED" | "SENT" | "DRAFT" | "EXPIRED",
): Promise<ActionResult> {
  return guarded(async () => {
    const next = z.enum(["ACCEPTED", "REJECTED", "SENT", "DRAFT", "EXPIRED"]).parse(status);

    const quote = await db.quote.findUnique({
      where: { id: quoteId },
      include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
    });
    if (!quote) return fail("That quotation no longer exists.");

    const current = quote.revisions[0];
    const decided = next === "ACCEPTED" || next === "REJECTED";

    if (decided && !current?.lockedAt) {
      return fail("Send this quotation before recording the client's decision.");
    }

    await db.quote.update({
      where: { id: quoteId },
      data: {
        status: QuoteStatus[next],
        decidedAt: decided ? new Date() : null,
        // Acceptance attaches to the specific revision the client agreed to.
        acceptedRevisionId: next === "ACCEPTED" ? (current?.id ?? null) : null,
      },
    });

    touch(quoteId);
    return ok();
  });
}

/**
 * Start the next revision as a copy of the current one. This is the only way to
 * change a quotation that has already gone out.
 */
export async function createRevisionAction(
  quoteId: string,
): Promise<ActionResult<{ revisionId: string }>> {
  return guarded(async () => {
    const quote = await db.quote.findUnique({
      where: { id: quoteId },
      include: {
        revisions: {
          orderBy: { version: "desc" },
          take: 1,
          include: { units: { include: { lines: true }, orderBy: { sortOrder: "asc" } } },
        },
      },
    });
    if (!quote) return fail("That quotation no longer exists.");

    const source = quote.revisions[0];
    if (!source) return fail("This quotation has no revision to copy.");
    if (!source.lockedAt) {
      return fail("The current revision is still a draft — edit it directly.");
    }

    const overheads = await getOverheads();
    const validUntil = new Date();
    const settings = await getSettings();
    validUntil.setDate(validUntil.getDate() + settings.defaultValidity);

    const revisionId = await db.$transaction(async (tx) => {
      const created = await tx.quoteRevision.create({
        data: {
          quoteId,
          version: source.version + 1,
          projectDays: source.projectDays,
          overheadOn: source.overheadOn,
          marginPct: source.marginPct,
          discountPct: source.discountPct,
          gstOn: source.gstOn,
          gstPct: source.gstPct,
          terms: source.terms,
          notes: source.notes,
          overheadLabel: source.overheadLabel,
          validUntil,
          // Re-price against today's expenses, not the ones frozen into the
          // revision being copied.
          overheadMonthly: overheads.monthlyTotal,
          overheadDivisor: overheads.divisor,
          overheadPerDay: round2(overheads.perDay),
          materialsCost: source.materialsCost,
          overheadCost: source.overheadCost,
          cogs: source.cogs,
          marginAmount: source.marginAmount,
          discountAmount: source.discountAmount,
          taxableAmount: source.taxableAmount,
          gstAmount: source.gstAmount,
          grandTotal: source.grandTotal,
          netMargin: source.netMargin,
        },
      });

      for (const u of source.units) {
        const unit = await tx.quoteUnit.create({
          data: {
            revisionId: created.id,
            name: u.name,
            type: u.type,
            sortOrder: u.sortOrder,
          },
        });
        if (u.lines.length > 0) {
          await tx.quoteLine.createMany({
            data: u.lines
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((l) => ({
                unitId: unit.id,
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

      await tx.quote.update({
        where: { id: quoteId },
        data: { currentRevisionId: created.id, status: QuoteStatus.DRAFT, decidedAt: null },
      });

      return created.id;
    });

    touch(quoteId);
    return ok({ revisionId });
  });
}

/**
 * Escape hatch for sending by mistake. Only the latest revision can be
 * unlocked, and only while the client has not recorded a decision — an accepted
 * quotation is a record of what was agreed and stays read-only.
 */
export async function unlockRevisionAction(quoteId: string): Promise<ActionResult> {
  return guarded(async () => {
    const quote = await db.quote.findUnique({
      where: { id: quoteId },
      include: { revisions: { orderBy: { version: "desc" }, take: 1 } },
    });
    if (!quote) return fail("That quotation no longer exists.");
    if (quote.status === QuoteStatus.ACCEPTED || quote.status === QuoteStatus.REJECTED) {
      return fail("This quotation has been decided. Create a new revision instead.");
    }

    const current = quote.revisions[0];
    if (!current?.lockedAt) return fail("This revision is already editable.");

    await db.$transaction([
      db.quoteRevision.update({
        where: { id: current.id },
        data: { lockedAt: null, sentAt: null },
      }),
      db.quote.update({
        where: { id: quoteId },
        data: { status: QuoteStatus.DRAFT, sentAt: null },
      }),
    ]);

    touch(quoteId);
    return ok();
  });
}

// ── duplicate & remove ─────────────────────────────────────────────────────

export async function duplicateQuoteAction(
  quoteId: string,
): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const source = await db.quote.findUnique({
      where: { id: quoteId },
      include: {
        revisions: {
          orderBy: { version: "desc" },
          take: 1,
          include: { units: { include: { lines: true }, orderBy: { sortOrder: "asc" } } },
        },
      },
    });
    if (!source) return fail("That quotation no longer exists.");

    const rev = source.revisions[0];
    const [settings, overheads] = await Promise.all([getSettings(), getOverheads()]);
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + settings.defaultValidity);

    const newId = await db.$transaction(async (tx) => {
      const qno = await nextQuoteNumber(tx, settings.quotePrefix);
      const quote = await tx.quote.create({
        data: {
          qno,
          projectType: source.projectType,
          site: source.site,
          clientId: source.clientId,
          status: QuoteStatus.DRAFT,
        },
      });

      // A duplicate starts fresh at Rev A: it is a new negotiation, not a
      // continuation of the old one's history.
      const created = await tx.quoteRevision.create({
        data: {
          quoteId: quote.id,
          version: 1,
          projectDays: rev?.projectDays ?? 0,
          overheadOn: rev?.overheadOn ?? true,
          marginPct: rev?.marginPct ?? settings.defaultMargin,
          discountPct: rev?.discountPct ?? 0,
          gstOn: rev?.gstOn ?? true,
          gstPct: rev?.gstPct ?? settings.defaultGstPct,
          terms: rev?.terms ?? settings.defaultTerms,
          overheadLabel: rev?.overheadLabel ?? settings.overheadLabel,
          validUntil,
          overheadMonthly: overheads.monthlyTotal,
          overheadDivisor: overheads.divisor,
          overheadPerDay: round2(overheads.perDay),
        },
      });

      for (const u of rev?.units ?? []) {
        const unit = await tx.quoteUnit.create({
          data: { revisionId: created.id, name: u.name, type: u.type, sortOrder: u.sortOrder },
        });
        if (u.lines.length > 0) {
          await tx.quoteLine.createMany({
            data: u.lines.map((l) => ({
              unitId: unit.id,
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

      await tx.quote.update({
        where: { id: quote.id },
        data: { currentRevisionId: created.id },
      });

      return quote.id;
    });

    touch(newId);
    return ok({ id: newId });
  });
}

/** Archive, not delete — quotation numbers must never be silently reused. */
export async function archiveQuoteAction(quoteId: string): Promise<ActionResult> {
  return guarded(async () => {
    await db.quote.update({ where: { id: quoteId }, data: { archivedAt: new Date() } });
    touch(quoteId);
    return ok();
  });
}
