import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prisma CLI configuration.
 *
 * DATABASE_URL is read through process.env rather than Prisma's `env()` helper
 * on purpose. `env()` throws the moment the config file is *loaded*, which
 * means `prisma generate` — a command that never touches a database — fails
 * with "Failed to load config file … Cannot resolve environment variable".
 * On Vercel that surfaces as an early build failure whose message points at the
 * config file rather than at the missing variable.
 *
 * Leaving the url undefined lets `generate` succeed anywhere, while the commands
 * that genuinely need a connection (`migrate`, `db push`, `studio`) still fail —
 * with Prisma's own message naming the datasource.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    ...(process.env.DATABASE_URL ? { url: process.env.DATABASE_URL } : {}),
    // Only set when you actually have a separate shadow database. Neon and
    // Supabase poolers cannot run migrations, so point this at the direct
    // (non-pooled) connection string there. Left unset, Prisma manages a
    // temporary shadow database itself.
    ...(process.env.SHADOW_DATABASE_URL
      ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL }
      : {}),
  },
});
