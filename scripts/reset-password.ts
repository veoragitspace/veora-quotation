import "dotenv/config";
import { createInterface } from "node:readline/promises";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

/**
 * Set the login password from the command line.
 *
 *   npm run reset-password
 *   npm run reset-password -- you@example.com
 *
 * There is one login and no email server, so without this a forgotten password
 * locks you out of your own rate library permanently. Anyone who can run this
 * already has your database credentials, so it grants nothing they did not have.
 */

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set — check your .env file.");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  const users = await db.user.findMany({
    select: { id: true, email: true },
    orderBy: { createdAt: "asc" },
  });

  if (users.length === 0) {
    console.log("\nNo login exists yet. Open the app and it will walk you through setup.\n");
    return;
  }

  const requested = process.argv[2]?.trim().toLowerCase();
  const user = requested ? users.find((u) => u.email === requested) : users[0];

  if (!user) {
    console.error(`\nNo account for "${requested}". Existing accounts:`);
    for (const u of users) console.error(`  · ${u.email}`);
    console.error("");
    process.exitCode = 1;
    return;
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log(`\nResetting the password for ${user.email}\n`);
    // Note: this echoes. It is a local terminal on your own machine, and hiding
    // it reliably across shells is more fragility than the secrecy is worth.
    const first = (await rl.question("New password (8+ characters): ")).trim();
    if (first.length < 8) {
      console.error("\nToo short — nothing changed.\n");
      process.exitCode = 1;
      return;
    }
    const second = (await rl.question("Type it again: ")).trim();
    if (first !== second) {
      console.error("\nThose do not match — nothing changed.\n");
      process.exitCode = 1;
      return;
    }

    await db.user.update({
      where: { id: user.id },
      // Trimmed above, matching how the app normalises passwords on login.
      data: { passwordHash: await bcrypt.hash(first, 12) },
    });

    console.log(`\n✓ Password updated. Sign in as ${user.email}.\n`);
  } finally {
    rl.close();
  }
}

main()
  .catch((e) => {
    console.error("\nCould not reset the password:\n", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
