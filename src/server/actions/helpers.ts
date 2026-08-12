import "server-only";
import { ZodError } from "zod";
import { requireSession } from "../auth";

/**
 * Server actions return a result object rather than throwing.
 *
 * A thrown error inside a server action reaches the client as a generic
 * "An error occurred in the Server Components render" with the message stripped
 * in production — useless for telling someone their margin is out of range. So
 * expected failures come back as data and get rendered next to the field.
 */

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok(): ActionResult<undefined>;
export function ok<T>(data: T): ActionResult<T>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

export function fail<T = undefined>(
  error: string,
  fieldErrors?: Record<string, string>,
): ActionResult<T> {
  return { ok: false, error, fieldErrors };
}

/**
 * Wrap an action body: require a session, translate validation errors into
 * field messages, and keep unexpected errors off the client while still
 * logging them server-side.
 */
export async function guarded<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    await requireSession();
    return await fn();
  } catch (e) {
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of e.issues) {
        const key = issue.path.join(".") || "_";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return fail("Please check the highlighted fields.", fieldErrors);
    }
    if (e instanceof Error && e.message === "Not signed in.") {
      return fail("Your session expired. Please sign in again.");
    }
    console.error("[action]", e);
    return fail("Something went wrong. Please try again.");
  }
}
