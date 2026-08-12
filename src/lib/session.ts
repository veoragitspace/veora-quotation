import { SignJWT, jwtVerify } from "jose";
import { authSecret } from "./env";

/**
 * Edge-safe session token handling.
 *
 * Deliberately free of `server-only`, Prisma and bcrypt so that middleware —
 * which runs on the edge runtime — can verify a session without dragging Node
 * built-ins into a bundle that cannot have them. Password hashing and database
 * access live in src/server/auth.ts instead.
 */

export const SESSION_COOKIE = "veora_session";
export const SESSION_DAYS = 30;

export interface SessionPayload {
  userId: string;
  email: string;
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(authSecret());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.email !== "string") return null;
    return { userId: payload.sub, email: payload.email };
  } catch {
    // Expired, tampered with, or signed under a rotated secret — all of which
    // mean "not signed in", and none worth distinguishing to the caller.
    return null;
  }
}
