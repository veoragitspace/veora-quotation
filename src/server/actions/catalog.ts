"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UNITS } from "@/lib/units";
import { getSession } from "../auth";
import { db } from "../db";
import { fail, guarded, ok, type ActionResult } from "./helpers";

/**
 * Rate-master mutations.
 *
 * Two rules run through all of this:
 *  · Nothing is hard-deleted while a quotation might refer to it — items and
 *    sections are archived, so history stays readable.
 *  · Every rate change is written to RateHistory, because "why was this job
 *    less profitable than the same job in March" is a question worth answering.
 */

const idSchema = z.string().min(1);
const nameSchema = z.string().trim().min(1, "Give it a name.").max(200);
const rateSchema = z
  .number({ message: "Enter a number." })
  .min(0, "A cost cannot be negative.")
  .max(99_999_999, "That is larger than this field allows.");
const unitSchema = z.enum(UNITS);

function touch() {
  revalidatePath("/rates");
  revalidatePath("/quotes", "layout");
}

// ── sections ───────────────────────────────────────────────────────────────

export async function createSectionAction(): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const last = await db.section.findFirst({ orderBy: { num: "desc" } });
    const nextNum = String(Number(last?.num ?? "0") + 1).padStart(2, "0");
    const count = await db.section.count();

    const section = await db.section.create({
      data: {
        num: nextNum,
        name: "New section",
        unitDefault: "pc",
        custom: true,
        sortOrder: count,
        columns: { create: [{ label: "Type", sortOrder: 0 }] },
      },
    });
    touch();
    return ok({ id: section.id });
  });
}

export async function updateSectionAction(input: {
  id: string;
  name?: string;
  unitDefault?: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({
        id: idSchema,
        name: nameSchema.optional(),
        unitDefault: unitSchema.optional(),
      })
      .parse(input);

    await db.section.update({
      where: { id: data.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.unitDefault !== undefined ? { unitDefault: data.unitDefault } : {}),
      },
    });
    touch();
    return ok();
  });
}

export async function archiveSectionAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    await db.section.update({ where: { id }, data: { archivedAt: new Date() } });
    touch();
    return ok();
  });
}

// ── columns ────────────────────────────────────────────────────────────────

/** Add a column to a section — every item in it gains the attribute. */
export async function addColumnAction(input: {
  sectionId: string;
  label: string;
  /** Optional value to set on the item that triggered this. */
  itemId?: string;
  value?: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({
        sectionId: idSchema,
        label: z.string().trim().min(1, "Name the detail.").max(60),
        itemId: idSchema.optional(),
        value: z.string().max(300).optional(),
      })
      .parse(input);

    const clash = await db.sectionColumn.findFirst({
      where: { sectionId: data.sectionId, label: data.label },
    });
    if (clash) return fail(`This section already has a "${data.label}" column.`);

    const count = await db.sectionColumn.count({ where: { sectionId: data.sectionId } });

    await db.$transaction(async (tx) => {
      const column = await tx.sectionColumn.create({
        data: { sectionId: data.sectionId, label: data.label, sortOrder: count },
      });
      if (data.itemId && data.value) {
        await tx.itemAttr.create({
          data: { itemId: data.itemId, columnId: column.id, value: data.value },
        });
      }
    });

    touch();
    return ok();
  });
}

export async function deleteColumnAction(columnId: string): Promise<ActionResult> {
  return guarded(async () => {
    // Values cascade with the column. Quotation lines are unaffected: they hold
    // their own snapshot of the description text.
    await db.sectionColumn.delete({ where: { id: columnId } });
    touch();
    return ok();
  });
}

// ── items ──────────────────────────────────────────────────────────────────

export async function createItemAction(sectionId: string): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const section = await db.section.findUnique({ where: { id: sectionId } });
    if (!section) return fail("That section no longer exists.");

    // New items sort to the top so you can see what you just added.
    const first = await db.catalogItem.findFirst({
      where: { sectionId },
      orderBy: { sortOrder: "asc" },
    });

    const item = await db.catalogItem.create({
      data: {
        sectionId,
        name: "New item",
        unit: section.unitDefault,
        rate: 0,
        sortOrder: (first?.sortOrder ?? 0) - 1,
      },
    });
    touch();
    return ok({ id: item.id });
  });
}

export async function updateItemAction(input: {
  id: string;
  name?: string;
  unit?: string;
  rate?: number;
  notes?: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({
        id: idSchema,
        name: nameSchema.optional(),
        unit: unitSchema.optional(),
        rate: rateSchema.optional(),
        notes: z.string().max(2000).optional(),
      })
      .parse(input);

    const existing = await db.catalogItem.findUnique({ where: { id: data.id } });
    if (!existing) return fail("That item no longer exists.");

    const session = await getSession();
    const oldRate = Number(existing.rate);
    const rateChanged = data.rate !== undefined && data.rate !== oldRate;

    await db.$transaction(async (tx) => {
      await tx.catalogItem.update({
        where: { id: data.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.unit !== undefined ? { unit: data.unit } : {}),
          ...(data.rate !== undefined ? { rate: data.rate } : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
        },
      });
      if (rateChanged) {
        await tx.rateHistory.create({
          data: {
            itemId: data.id,
            oldRate,
            newRate: data.rate!,
            changedBy: session?.email ?? null,
          },
        });
      }
    });

    touch();
    return ok();
  });
}

export async function setItemAttrAction(input: {
  itemId: string;
  columnId: string;
  value: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({ itemId: idSchema, columnId: idSchema, value: z.string().max(300) })
      .parse(input);

    await db.itemAttr.upsert({
      where: { itemId_columnId: { itemId: data.itemId, columnId: data.columnId } },
      create: data,
      update: { value: data.value },
    });
    touch();
    return ok();
  });
}

export async function archiveItemAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    await db.catalogItem.update({ where: { id }, data: { archivedAt: new Date() } });
    touch();
    return ok();
  });
}

// ── item-only extras ───────────────────────────────────────────────────────

export async function addExtraAction(input: {
  itemId: string;
  label: string;
  value: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({
        itemId: idSchema,
        label: z.string().trim().min(1, "Name the detail.").max(60),
        value: z.string().max(300),
      })
      .parse(input);

    const count = await db.itemExtra.count({ where: { itemId: data.itemId } });
    await db.itemExtra.create({ data: { ...data, sortOrder: count } });
    touch();
    return ok();
  });
}

export async function updateExtraAction(input: {
  id: string;
  value: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z.object({ id: idSchema, value: z.string().max(300) }).parse(input);
    await db.itemExtra.update({ where: { id: data.id }, data: { value: data.value } });
    touch();
    return ok();
  });
}

export async function deleteExtraAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    await db.itemExtra.delete({ where: { id } });
    touch();
    return ok();
  });
}
