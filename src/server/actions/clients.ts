"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { guarded, ok, type ActionResult } from "./helpers";

const clientSchema = z.object({
  name: z.string().trim().min(1, "Enter the client's name.").max(200),
  phone: z.string().trim().max(60).default(""),
  email: z.union([z.literal(""), z.string().email("Enter a valid email.")]).default(""),
  address: z.string().trim().max(500).default(""),
  notes: z.string().max(5000).default(""),
});

export async function createClientAction(input: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const data = clientSchema.parse(input);
    const client = await db.client.create({ data });
    revalidatePath("/clients");
    return ok({ id: client.id });
  });
}

export async function updateClientAction(input: {
  id: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}): Promise<ActionResult> {
  return guarded(async () => {
    const data = clientSchema.partial().extend({ id: z.string().min(1) }).parse(input);
    const { id, ...rest } = data;
    await db.client.update({ where: { id }, data: rest });
    revalidatePath("/clients");
    revalidatePath("/quotes", "layout");
    return ok();
  });
}

/**
 * Archive rather than delete: quotations keep their client link, so removing
 * the row outright would blank out the name on every past quotation.
 */
export async function archiveClientAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    await db.client.update({ where: { id }, data: { archivedAt: new Date() } });
    revalidatePath("/clients");
    return ok();
  });
}

/**
 * Find an existing client by name, or create one. Lets the quote builder accept
 * a typed name without forcing a trip to the client screen first.
 */
export async function findOrCreateClientAction(
  name: string,
  phone = "",
): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const clean = z.string().trim().min(1, "Enter the client's name.").max(200).parse(name);

    const existing = await db.client.findFirst({
      where: { name: { equals: clean, mode: "insensitive" }, archivedAt: null },
    });
    if (existing) {
      // Fill in a phone number we did not have before, but never overwrite one.
      if (phone && !existing.phone) {
        await db.client.update({ where: { id: existing.id }, data: { phone } });
      }
      return ok({ id: existing.id });
    }

    const created = await db.client.create({ data: { name: clean, phone } });
    revalidatePath("/clients");
    return ok({ id: created.id });
  });
}
