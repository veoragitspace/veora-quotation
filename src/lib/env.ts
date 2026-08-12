/**
 * Environment contract.
 *
 * Read through these accessors rather than touching process.env directly, so a
 * missing variable fails immediately with an actionable message instead of
 * surfacing later as an unexplained 500.
 */

function required(name: string): string {
  const v = process.env[name];
  if (!v || v.trim() === "") {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example for what it should contain.`,
    );
  }
  return v;
}

export function databaseUrl(): string {
  return required("DATABASE_URL");
}

/**
 * Signing key for the session cookie. Generate with:
 *   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
 *
 * Rotating this logs everyone out, which is the intended way to revoke access.
 */
export function authSecret(): Uint8Array {
  const secret = required("AUTH_SECRET");
  if (secret.length < 32) {
    throw new Error("AUTH_SECRET must be at least 32 characters — generate a fresh random value.");
  }
  return new TextEncoder().encode(secret);
}

export const isProduction = process.env.NODE_ENV === "production";
