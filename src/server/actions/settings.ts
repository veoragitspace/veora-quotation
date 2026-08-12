"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { fail, guarded, ok, type ActionResult } from "./helpers";

/** Company identity, quoting defaults, and the fixed-expense sheet. */

const pctSchema = z.number().min(0, "Cannot be negative.").max(100, "Cannot exceed 100%.");

export async function updateSettingsAction(input: {
  companyName?: string;
  addressLine?: string;
  city?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  website?: string;
  quotePrefix?: string;
  defaultMargin?: number;
  defaultGstPct?: number;
  defaultValidity?: number;
  defaultTerms?: string;
  overheadDivisor?: number;
  overheadLabel?: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({
        companyName: z.string().trim().max(200).optional(),
        addressLine: z.string().trim().max(300).optional(),
        city: z.string().trim().max(120).optional(),
        phone: z.string().trim().max(60).optional(),
        email: z.union([z.literal(""), z.string().email("Enter a valid email.")]).optional(),
        gstin: z.string().trim().max(20).optional(),
        website: z.string().trim().max(200).optional(),
        quotePrefix: z
          .string()
          .trim()
          .max(10)
          .regex(/^[A-Za-z0-9-]*$/, "Letters, numbers and hyphens only.")
          .optional(),
        defaultMargin: z.number().min(0).max(1000, "That markup is out of range.").optional(),
        defaultGstPct: pctSchema.optional(),
        defaultValidity: z.number().int().min(1).max(365).optional(),
        defaultTerms: z.string().max(5000).optional(),
        overheadDivisor: z
          .number()
          .min(1, "There is at least one working day in a month.")
          .max(31, "A month has at most 31 days.")
          .optional(),
        overheadLabel: z
          .string()
          .trim()
          .min(1, "Give the overhead line a name the client can read.")
          .max(120)
          .optional(),
      })
      .parse(input);

    await db.companySettings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", ...data },
      update: data,
    });

    revalidatePath("/", "layout");
    return ok();
  });
}

/** Store a logo as a data: URI so the PDF renderer needs no file storage. */
export async function updateLogoAction(dataUrl: string | null): Promise<ActionResult> {
  return guarded(async () => {
    if (dataUrl !== null) {
      if (!/^data:image\/(png|jpeg|jpg);base64,/.test(dataUrl)) {
        return fail("Upload a PNG or JPEG image.");
      }
      // ~1.37x base64 overhead; 1.5 MB of encoded text is a generous letterhead
      // and keeps the settings row small enough to fetch on every page.
      if (dataUrl.length > 1_500_000) {
        return fail("That image is too large — keep it under about 1 MB.");
      }
    }

    await db.companySettings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", logoDataUrl: dataUrl },
      update: { logoDataUrl: dataUrl },
    });

    revalidatePath("/", "layout");
    return ok();
  });
}

// ── fixed expenses ─────────────────────────────────────────────────────────

export async function createExpenseAction(): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const count = await db.overheadExpense.count();
    const e = await db.overheadExpense.create({
      data: { name: "New expense", amount: 0, sortOrder: count },
    });
    revalidatePath("/expenses");
    return ok({ id: e.id });
  });
}

export async function updateExpenseAction(input: {
  id: string;
  name?: string;
  amount?: number;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = z
      .object({
        id: z.string().min(1),
        name: z.string().trim().max(200).optional(),
        amount: z
          .number()
          .min(0, "An expense cannot be negative.")
          .max(999_999_999)
          .optional(),
      })
      .parse(input);

    await db.overheadExpense.update({
      where: { id: data.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
      },
    });
    revalidatePath("/expenses");
    return ok();
  });
}

export async function deleteExpenseAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    await db.overheadExpense.delete({ where: { id } });
    revalidatePath("/expenses");
    return ok();
  });
}
