import "server-only";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { isProduction } from "@/lib/env";
import {
  SESSION_COOKIE,
  SESSION_DAYS,
  type SessionPayload,
  signSession,
  verifySession,
} from "@/lib/session";
import { db } from "./db";

/**
 * Server-side auth: cookies, password hashing, credential checks.
 *
 * Token signing/verification itself lives in src/lib/session.ts so middleware
 * can share it on the edge runtime.
 */

export { SESSION_COOKIE, signSession, verifySession };
export type { SessionPayload };

/**
 * Current session, or null. Memoised per request so a page and its layout do
 * not each pay for a separate verification.
 */
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySession(token);
});

/** Session, or throw. Guards every server action that mutates data. */
export async function requireSession(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) throw new Error("Not signed in.");
  return session;
}

/**
 * Whether this request actually arrived over HTTPS.
 *
 * This used to be `secure: isProduction`, which is wrong in a way that only
 * shows up in one browser. `next start` sets NODE_ENV=production, so running
 * the app locally marked the session cookie `Secure` while serving it over
 * plain http://localhost. Chrome and Firefox make an exception for localhost
 * and store it anyway; Safari does not. The result was a sign-in that succeeded
 * on the server, set a cookie Safari threw away, redirected to the dashboard,
 * found no session and bounced back to the login page — with no error, because
 * nothing had failed.
 *
 * Deciding from the request instead of the build mode gets every case right:
 * Secure behind real TLS, not Secure on a loopback address.
 */
async function requestIsHttps(): Promise<boolean> {
  const h = await headers();

  // Authoritative behind any reverse proxy — Vercel, nginx, Cloudflare.
  const forwarded = h.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]!.trim() === "https";

  // No proxy header. Loopback is served over plain http in practice.
  const host = (h.get("host") ?? "").toLowerCase();
  if (/^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?$/.test(host)) return false;

  // A real hostname with no proxy header: trust TLS in production only.
  return isProduction;
}

export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await requestIsHttps(),
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

// ── password handling ──────────────────────────────────────────────────────

/** Cost 12: slow enough to matter to an attacker, fast enough to log in. */
const BCRYPT_ROUNDS = 12;

/**
 * Strip surrounding whitespace, applied identically when setting a password and
 * when checking one.
 *
 * Passwords get pasted — from a password manager, a WhatsApp message, an email
 * to a new fitter — and a paste routinely carries a trailing space. Rejecting
 * that looks exactly like a wrong password, and the only honest error message
 * ("not recognised") gives the person no way to work it out.
 *
 * The cost is that a password cannot begin or end with a space. Nobody chooses
 * one that does on purpose, and because the same normalisation runs on both
 * sides the two can never disagree.
 */
function normalizePassword(plain: string): string {
  return plain.trim();
}

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(normalizePassword(plain), BCRYPT_ROUNDS);
}

export function checkPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(normalizePassword(plain), hash);
}

/**
 * Hash of a throwaway value, compared against when the email is unknown.
 * Without it an unknown email returns instantly while a wrong password takes
 * ~250ms, which tells an attacker which addresses exist.
 */
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEe.gYr/9Xk6Ib7SEXvfmYU8Kk5aEBnxSF6";

/**
 * Why a sign-in failed, so the form can point at the field that is wrong.
 *
 * Public sign-up sites keep this vague to avoid confirming which addresses have
 * accounts. That reasoning does not transfer here: this workspace has exactly
 * one login, its owner knows their own address, and there is no directory to
 * mine. Weighed against someone locked out of their own rate library by a
 * message that will not say which half is wrong, being specific is the better
 * trade. If you ever open this up to many users, collapse both branches back to
 * one message in loginAction.
 */
export type CredentialFailure = "unknown-email" | "wrong-password";

export type CredentialResult =
  | { ok: true; user: { id: string; email: string } }
  | { ok: false; reason: CredentialFailure };

export async function verifyCredentials(
  email: string,
  password: string,
): Promise<CredentialResult> {
  const user = await db.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true, email: true, passwordHash: true },
  });

  if (!user) {
    // Same work as a real check, so an unknown email takes the same time.
    await checkPassword(password, DUMMY_HASH);
    return { ok: false, reason: "unknown-email" };
  }

  if (!(await checkPassword(password, user.passwordHash))) {
    return { ok: false, reason: "wrong-password" };
  }

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return { ok: true, user: { id: user.id, email: user.email } };
}

/** True before anybody has created a login — drives the first-run setup page. */
export async function needsSetup(): Promise<boolean> {
  return (await db.user.count()) === 0;
}
