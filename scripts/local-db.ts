/**
 * Local Postgres for development, with no Docker and no system install.
 *
 * `npm run db:local` starts a real PostgreSQL server from a binary vendored by
 * the embedded-postgres package, storing its data under .localdb/. Point
 * DATABASE_URL at it and everything — migrations, seed, the app — behaves
 * exactly as it will against Neon in production.
 *
 * This is a convenience for development only. Do not use it in production.
 */
import EmbeddedPostgres from "embedded-postgres";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const DATA_DIR = resolve(process.cwd(), ".localdb");
const PORT = Number(process.env.LOCAL_DB_PORT ?? 55432);
const USER = "veora";
const PASSWORD = "veora";
const DATABASE = "veora";

async function main() {
  mkdirSync(DATA_DIR, { recursive: true });

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
  });

  const fresh = process.argv.includes("--fresh");
  if (fresh) {
    console.log("Initialising a fresh cluster in .localdb …");
    await pg.initialise();
  }

  await pg.start();

  try {
    await pg.createDatabase(DATABASE);
    console.log(`Created database "${DATABASE}".`);
  } catch {
    // Already exists — the normal case on restart.
  }

  const url = `postgresql://${USER}:${PASSWORD}@localhost:${PORT}/${DATABASE}`;
  console.log("\nPostgres is running.\n");
  console.log(`  DATABASE_URL="${url}"\n`);
  console.log("Put that line in .env, then in another terminal run:");
  console.log("  npm run db:migrate && npm run db:seed && npm run dev\n");
  console.log("Press Ctrl-C to stop the server.\n");

  const shutdown = async () => {
    console.log("\nStopping Postgres …");
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
