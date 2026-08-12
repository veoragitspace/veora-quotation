import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * One Prisma client per process.
 *
 * Next dev reloads modules on every edit; without stashing the client on
 * globalThis you leak a connection pool per reload and Postgres starts refusing
 * connections after a few dozen saves.
 */

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and point it at your Postgres database.",
    );
  }

  const adapter = new PrismaPg({
    connectionString,
    // Serverless functions are short-lived; a big idle pool just wastes
    // Postgres connection slots. Tune via PG_POOL_MAX if you self-host.
    max: Number(process.env.PG_POOL_MAX ?? 5),
  });

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const db: PrismaClient = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
