"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DEFAULT_TERMS } from "@/lib/project-types";
import {
  clearSessionCookie,
  getSession,
  hashPassword,
  needsSetup,
  setSessionCookie,
  signSession,
  verifyCredentials,
} from "../auth";
import { db } from "../db";
import { fail, guarded, ok, type ActionResult } from "./helpers";

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.");
const passwordSchema = z
  .string()
  // Trim before measuring: "       a" is a one-character password, not eight.
  .trim()
  .min(8, "Use at least 8 characters.")
  .max(200, "That password is unreasonably long.");

function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const key = i.path.join(".") || "_";
    if (!out[key]) out[key] = i.message;
  }
  return out;
}

export async function loginAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = z
    .object({
      email: emailSchema,
      password: z.string().min(1, "Enter your password."),
    })
    .safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

  if (!parsed.success) {
    return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error));
  }

  const result = await verifyCredentials(parsed.data.email, parsed.data.password);

  if (!result.ok) {
    // Name the field that is actually wrong — see CredentialResult in auth.ts
    // for why this workspace can afford to be specific.
    return result.reason === "unknown-email"
      ? fail("No account was found with that email address.", {
          email: "We have no login for this address.",
        })
      : fail("That password is not correct.", {
          password: "Incorrect password. Retype it — the eye icon shows what you type.",
        });
  }

  await setSessionCookie(
    await signSession({ userId: result.user.id, email: result.user.email }),
  );
  return ok();
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
}

/**
 * First-run account creation. Only possible while no user exists — otherwise
 * anyone reaching /setup could mint themselves a login.
 */
export async function setupAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!(await needsSetup())) {
    return fail("This workspace already has a login. Sign in instead.");
  }

  const parsed = z
    .object({
      name: z.string().trim().max(120).optional(),
      companyName: z.string().trim().max(200).optional(),
      email: emailSchema,
      password: passwordSchema,
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, {
      message: "The two passwords do not match.",
      path: ["confirm"],
    })
    .safeParse({
      name: formData.get("name") ?? undefined,
      companyName: formData.get("companyName") ?? undefined,
      email: formData.get("email"),
      password: formData.get("password"),
      confirm: formData.get("confirm"),
    });

  if (!parsed.success) {
    return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error));
  }

  const { name, companyName, email, password } = parsed.data;
  const passwordHash = await hashPassword(password);

  // Re-check inside the transaction: two people hitting setup at the same
  // moment must not both succeed.
  const user = await db.$transaction(async (tx) => {
    if ((await tx.user.count()) > 0) return null;
    const created = await tx.user.create({
      data: { email, name: name || null, passwordHash },
    });
    await tx.companySettings.upsert({
      where: { id: "singleton" },
      create: {
        id: "singleton",
        companyName: companyName ?? "",
        defaultTerms: DEFAULT_TERMS,
      },
      update: companyName ? { companyName } : {},
    });
    return created;
  });

  if (!user) return fail("This workspace already has a login. Sign in instead.");

  await setSessionCookie(await signSession({ userId: user.id, email: user.email }));
  revalidatePath("/", "layout");
  return ok();
}

export async function changePasswordAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return guarded(async () => {
    const session = await getSession();
    if (!session) return fail("Your session expired. Please sign in again.");

    const parsed = z
      .object({
        current: z.string().min(1, "Enter your current password."),
        next: passwordSchema,
        confirm: z.string(),
      })
      .refine((v) => v.next === v.confirm, {
        message: "The two passwords do not match.",
        path: ["confirm"],
      })
      .safeParse({
        current: formData.get("current"),
        next: formData.get("next"),
        confirm: formData.get("confirm"),
      });

    if (!parsed.success) {
      return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error));
    }

    const verified = await verifyCredentials(session.email, parsed.data.current);
    if (!verified.ok) {
      return fail("Your current password is not correct.", {
        current: "Incorrect password.",
      });
    }

    await db.user.update({
      where: { id: session.userId },
      data: { passwordHash: await hashPassword(parsed.data.next) },
    });

    // Re-issue so the cookie stays valid for the full window after the change.
    await setSessionCookie(await signSession(session));
    return ok();
  });
}
