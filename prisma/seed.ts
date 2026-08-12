import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_TERMS } from "../src/lib/project-types";
import { SEED_EXPENSES, SEED_SECTIONS } from "./seed-data";

/**
 * Idempotent seed.
 *
 * Re-running this is safe: it only fills in what is missing. It will never
 * overwrite a rate you have edited, because losing a hand-tuned rate library to
 * an accidental `db seed` would be a genuinely expensive mistake.
 */

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set — copy .env.example to .env first.");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function seedSettings() {
  const existing = await db.companySettings.findUnique({ where: { id: "singleton" } });
  if (existing) {
    console.log("· settings      already present, left alone");
    return;
  }
  await db.companySettings.create({
    data: {
      id: "singleton",
      companyName: process.env.SEED_COMPANY_NAME ?? "",
      defaultTerms: DEFAULT_TERMS,
    },
  });
  console.log("✓ settings      created");
}

async function seedCatalog() {
  const count = await db.section.count();
  if (count > 0) {
    console.log(`· rate master   ${count} sections already present, left alone`);
    return;
  }

  for (const [sectionIndex, s] of SEED_SECTIONS.entries()) {
    const section = await db.section.create({
      data: {
        num: s.num,
        name: s.name,
        unitDefault: s.unitDefault,
        sortOrder: sectionIndex,
        columns: {
          create: s.columns.map((label, i) => ({ label, sortOrder: i })),
        },
      },
      include: { columns: true },
    });

    const columnByLabel = new Map(section.columns.map((c) => [c.label, c.id]));

    for (const [itemIndex, item] of s.items.entries()) {
      await db.catalogItem.create({
        data: {
          sectionId: section.id,
          name: item.name,
          unit: item.unit,
          rate: item.rate,
          sortOrder: itemIndex,
          attrs: {
            create: Object.entries(item.attrs)
              .map(([label, value]) => ({ columnId: columnByLabel.get(label), value }))
              .filter((a): a is { columnId: string; value: string } => Boolean(a.columnId)),
          },
        },
      });
    }
  }

  const items = await db.catalogItem.count();
  console.log(`✓ rate master   ${SEED_SECTIONS.length} sections, ${items} items`);
}

async function seedOverheads() {
  const count = await db.overheadExpense.count();
  if (count > 0) {
    console.log(`· expenses      ${count} already present, left alone`);
    return;
  }
  await db.overheadExpense.createMany({
    data: SEED_EXPENSES.map((e, i) => ({ name: e.name, amount: e.amount, sortOrder: i })),
  });
  console.log(`✓ expenses      ${SEED_EXPENSES.length} created`);
}

async function seedUser() {
  const count = await db.user.count();
  if (count > 0) {
    console.log("· login         user already exists, left alone");
    return;
  }

  const email = process.env.SEED_ADMIN_EMAIL;
  // Trimmed to match how the app normalises passwords on login.
  const password = process.env.SEED_ADMIN_PASSWORD?.trim();
  if (!email || !password) {
    console.log("· login         no SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD set —");
    console.log("                create your login on first visit to the app instead");
    return;
  }
  if (password.length < 8) {
    console.error("✗ login         SEED_ADMIN_PASSWORD must be at least 8 characters");
    process.exitCode = 1;
    return;
  }

  await db.user.create({
    data: {
      email: email.trim().toLowerCase(),
      name: process.env.SEED_ADMIN_NAME ?? null,
      passwordHash: await bcrypt.hash(password, 12),
    },
  });
  console.log(`✓ login         created for ${email}`);
}

async function main() {
  console.log("\nSeeding Veora Quotation\n");
  await seedSettings();
  await seedCatalog();
  await seedOverheads();
  await seedUser();
  console.log("\nDone.\n");
}

main()
  .catch((e) => {
    console.error("\nSeed failed:\n", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
