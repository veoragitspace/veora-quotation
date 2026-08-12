import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

/**
 * Clear the sample data and hand back an empty workspace.
 *
 *   npm run db:fresh            asks for confirmation first
 *   npm run db:fresh -- --force skip the prompt
 *
 * What it removes:
 *   · every quotation, revision, unit and priced line
 *   · every client
 *   · the quotation number counter, so numbering restarts at 001
 *   · every rate in the catalogue, set to ₹0 (see below)
 *   · every fixed-expense row
 *   · the company name, address, phone, email, GSTIN, website and logo
 *   · the rate-change history
 *
 * What it keeps:
 *   · your login
 *   · the catalogue STRUCTURE — 14 sections and their items, names, brands,
 *     attributes and units — because that scaffolding is hours of typing and
 *     is not what makes a rate wrong. Only the money is cleared.
 *   · quoting defaults: number prefix, markup, GST, validity, terms, and the
 *     name of the overhead line
 *
 * A ₹0 rate is deliberate. A wrong-but-plausible seeded cost can reach a client
 * unnoticed; a zero cannot, because the quotation totals nothing.
 */

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set — check your .env file.");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  const [quotes, clients, items, expenses, history] = await Promise.all([
    db.quote.count(),
    db.client.count(),
    db.catalogItem.count(),
    db.overheadExpense.count(),
    db.rateHistory.count(),
  ]);

  console.log("\nThis will permanently clear:\n");
  console.log(`  ${String(quotes).padStart(4)} quotation(s) and everything priced inside them`);
  console.log(`  ${String(clients).padStart(4)} client record(s)`);
  console.log(`  ${String(items).padStart(4)} catalogue rate(s) reset to ₹0 (names and units kept)`);
  console.log(`  ${String(expenses).padStart(4)} fixed-expense row(s), deleted outright`);
  console.log(`  ${String(history).padStart(4)} rate-change history entr(ies)`);
  console.log("       company name, address, phone, email, GSTIN, website, logo");
  console.log("\nYour login and the catalogue structure are kept.\n");

  if (!process.argv.includes("--force")) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const answer = (await rl.question('Type "yes" to continue: ')).trim().toLowerCase();
      if (answer !== "yes") {
        console.log("\nNothing was changed.\n");
        return;
      }
    } finally {
      rl.close();
    }
  }

  await db.$transaction(async (tx) => {
    // Quotes cascade to revisions → units → lines.
    await tx.quote.deleteMany({});
    await tx.client.deleteMany({});
    await tx.counter.deleteMany({});
    await tx.rateHistory.deleteMany({});

    await tx.catalogItem.updateMany({ data: { rate: 0 } });
    await tx.overheadExpense.deleteMany({});

    await tx.companySettings.updateMany({
      data: {
        companyName: "",
        addressLine: "",
        city: "",
        phone: "",
        email: "",
        gstin: "",
        website: "",
        logoDataUrl: null,
      },
    });
  });

  const remaining = await db.quote.count();
  const sections = await db.section.count();
  const keptItems = await db.catalogItem.count();

  console.log("\n✓ Cleared.\n");
  console.log(`  quotations      ${remaining}`);
  console.log(`  clients         ${await db.client.count()}`);
  console.log(`  rate sections   ${sections} kept, ${keptItems} items all at ₹0`);
  console.log("\nNext, in this order:");
  console.log("  1. Settings  — your company name, address and real GSTIN");
  console.log("  2. Expenses  — add your monthly fixed costs (the list starts empty)");
  console.log("  3. Rates     — your real purchase costs");
  console.log("\nThen your first quotation will be numbered 001.\n");
}

main()
  .catch((e) => {
    console.error("\nCould not clear the data:\n", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
