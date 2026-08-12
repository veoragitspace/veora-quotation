import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
    // Only set when you actually have a separate shadow database. Neon and
    // Supabase poolers cannot run migrations, so point this at the direct
    // (non-pooled) connection string there. Left unset, Prisma manages a
    // temporary shadow database itself — pointing it at the main database
    // would be refused, and rightly so.
    ...(process.env.SHADOW_DATABASE_URL
      ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL }
      : {}),
  },
});
