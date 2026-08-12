import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { computeTotals, deriveQty } from "../src/lib/pricing";
import { round2 } from "../src/lib/money";

/**
 * Creates a few realistic quotations so the dashboard, revision history and PDF
 * export have something to show. Safe to run more than once — every row it
 * creates is tagged and removed first.
 *
 *   npm run db:demo          add demo data
 *   npm run db:demo -- --clear   remove it again
 */

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const TAG = "[demo]";
const OVERHEAD = { monthly: 450_000, divisor: 30 };

interface SeedLine {
  section: string;
  name: string;
  attrs: string;
  uom: string;
  w?: number;
  h?: number;
  nos?: number;
  qty?: number;
  rate: number;
}

interface SeedUnit {
  name: string;
  type: string;
  lines: SeedLine[];
}

async function clear() {
  await db.quote.deleteMany({ where: { site: { startsWith: TAG } } });
  await db.client.deleteMany({ where: { notes: { startsWith: TAG } } });
}

async function createQuote(opts: {
  qno: string;
  clientId: string;
  projectType: string;
  site: string;
  issuedOn: Date;
  status: "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED";
  marginPct: number;
  discountPct: number;
  projectDays: number;
  units: SeedUnit[];
  /** Adds a locked earlier revision so the history strip has something in it. */
  withPriorRevision?: boolean;
}) {
  const quote = await db.quote.create({
    data: {
      qno: opts.qno,
      clientId: opts.clientId,
      projectType: opts.projectType,
      site: `${TAG} ${opts.site}`,
      issuedOn: opts.issuedOn,
      status: opts.status,
      sentAt: opts.status === "DRAFT" ? null : opts.issuedOn,
      decidedAt:
        opts.status === "ACCEPTED" || opts.status === "REJECTED" ? new Date() : null,
    },
  });

  const versions = opts.withPriorRevision ? [1, 2] : [1];
  let currentRevisionId = "";

  for (const version of versions) {
    const isLast = version === versions[versions.length - 1];
    // The earlier revision is the pre-negotiation price: same scope, more margin.
    const marginPct = isLast ? opts.marginPct : opts.marginPct + 8;
    const discountPct = isLast ? opts.discountPct : 0;

    const priced = opts.units.map((u, ui) => ({
      id: `${quote.id}-u${version}-${ui}`,
      lines: u.lines.map((l, li) => {
        const qty = deriveQty(l.uom, l.w ?? null, l.h ?? null, l.nos ?? null, l.qty ?? 0);
        return { id: `${quote.id}-l${version}-${ui}-${li}`, qty, rate: l.rate };
      }),
    }));

    const totals = computeTotals({
      units: priced,
      projectDays: opts.projectDays,
      overheadOn: true,
      overheadMonthly: OVERHEAD.monthly,
      overheadDivisor: OVERHEAD.divisor,
      marginPct,
      discountPct,
      gstOn: true,
      gstPct: 18,
    });

    const locked = !isLast || opts.status !== "DRAFT";
    const validUntil = new Date(opts.issuedOn);
    validUntil.setDate(validUntil.getDate() + 15);

    const revision = await db.quoteRevision.create({
      data: {
        quoteId: quote.id,
        version,
        lockedAt: locked ? opts.issuedOn : null,
        sentAt: locked ? opts.issuedOn : null,
        projectDays: opts.projectDays,
        overheadOn: true,
        marginPct,
        discountPct,
        gstOn: true,
        gstPct: 18,
        validUntil,
        terms:
          "1. 50% advance with order, 40% before dispatch, 10% on installation.\n" +
          "2. Quote valid for 15 days from date of issue.\n" +
          "3. Delivery in 4–6 weeks from design sign-off and advance.\n" +
          "4. Civil, plumbing, electrical points and appliances not included unless listed.\n" +
          "5. Rates as per finalized drawings; site variations billed at actuals.",
        overheadMonthly: OVERHEAD.monthly,
        overheadDivisor: OVERHEAD.divisor,
        overheadPerDay: round2(OVERHEAD.monthly / OVERHEAD.divisor),
        materialsCost: totals.materials,
        overheadCost: totals.overheadCost,
        cogs: totals.cogs,
        marginAmount: totals.marginAmount,
        discountAmount: totals.discountAmount,
        taxableAmount: totals.subtotal,
        gstAmount: totals.gstAmount,
        grandTotal: totals.grandTotal,
        netMargin: totals.netMargin,
      },
    });

    for (const [ui, u] of opts.units.entries()) {
      const unit = await db.quoteUnit.create({
        data: { revisionId: revision.id, name: u.name, type: u.type, sortOrder: ui },
      });
      await db.quoteLine.createMany({
        data: u.lines.map((l, li) => {
          const qty = deriveQty(l.uom, l.w ?? null, l.h ?? null, l.nos ?? null, l.qty ?? 0);
          return {
            unitId: unit.id,
            sectionLabel: l.section,
            name: l.name,
            attrsText: l.attrs,
            note: "",
            uom: l.uom,
            widthFt: l.w ?? null,
            heightFt: l.h ?? null,
            nos: l.nos ?? null,
            qty,
            rate: l.rate,
            amount: round2(qty * l.rate),
            sortOrder: li,
          };
        }),
      });
    }

    currentRevisionId = revision.id;
  }

  await db.quote.update({
    where: { id: quote.id },
    data: {
      currentRevisionId,
      acceptedRevisionId: opts.status === "ACCEPTED" ? currentRevisionId : null,
    },
  });

  return quote;
}

const KITCHEN: SeedUnit = {
  name: "Kitchen — L shape",
  type: "Kitchen",
  lines: [
    { section: "04 Carcass", name: "Base / wall carcass", attrs: "BWP ply 18mm · 0.8mm liner laminate", uom: "sqft", w: 12, h: 2.5, nos: 1, rate: 1250 },
    { section: "04 Carcass", name: "Base / wall carcass", attrs: "HDHMR 18mm · 0.8mm liner laminate", uom: "sqft", w: 10, h: 2, nos: 1, rate: 1050 },
    { section: "05 Shutter", name: "Shutter", attrs: "Acrylic high-gloss · MDF 18mm", uom: "sqft", w: 12, h: 2.5, nos: 1, rate: 1150 },
    { section: "01 Mica", name: "Inner liner laminate 8×4", attrs: "Any (economy) · 0.8mm · Matt White", uom: "sheet", qty: 6, rate: 650 },
    { section: "07 Hardware", name: "Soft-close hinge", attrs: "Hettich · Onsys / clip-on", uom: "pc", qty: 18, rate: 320 },
    { section: "07 Hardware", name: "Tandem drawer box", attrs: "Hettich · InnoTech Atira", uom: "set", qty: 5, rate: 3200 },
    { section: "07 Hardware", name: "Magic corner unit", attrs: "Hafele · LH/RH", uom: "set", qty: 1, rate: 18500 },
    { section: "08 Handles", name: "Gola profile", attrs: "Aluminum · Champagne / black", uom: "rft", qty: 22, rate: 620 },
    { section: "12 Miscellaneous", name: "Edge banding", attrs: "2mm PVC, machine pressed", uom: "rmt", qty: 68, rate: 14 },
    { section: "09 Lights & Adapter", name: "Profile light + diffuser", attrs: "Aluminum recessed · With strip", uom: "mtr", qty: 8, rate: 520 },
    { section: "10 Installation", name: "Kitchen installation", attrs: "Carcass + shutters + hardware", uom: "sqft", w: 12, h: 2.5, nos: 1, rate: 120 },
    { section: "11 Porter / Transportation", name: "Tempo (within city)", attrs: "Tata Ace / similar", uom: "trip", qty: 2, rate: 3500 },
  ],
};

const vanity = (n: number): SeedUnit => ({
  name: `Vanity ${n}`,
  type: "Vanity",
  lines: [
    { section: "04 Carcass", name: "Tall / loft carcass", attrs: "Marine ply · Liner laminate", uom: "sqft", w: 3, h: 2, nos: 1, rate: 1350 },
    { section: "05 Shutter", name: "Shutter", attrs: "PU paint (5-coat) · HDHMR 18mm", uom: "sqft", w: 3, h: 1.5, nos: 1, rate: 1650 },
    { section: "07 Hardware", name: "Soft-close hinge", attrs: "Hafele · Metalla SM", uom: "pc", qty: 4, rate: 360 },
    { section: "08 Handles", name: "Pull handle", attrs: "Matte black · 12 inch", uom: "pc", qty: 2, rate: 420 },
    { section: "12 Miscellaneous", name: "Silicone sealant", attrs: "Per tube", uom: "pc", qty: 2, rate: 280 },
    { section: "10 Installation", name: "Wardrobe installation", attrs: "Full fitment", uom: "sqft", w: 3, h: 2, nos: 1, rate: 100 },
  ],
});

const WARDROBE: SeedUnit = {
  name: "Master wardrobe",
  type: "Wardrobe",
  lines: [
    { section: "04 Carcass", name: "Base / wall carcass", attrs: "HDHMR 18mm · 0.8mm liner laminate", uom: "sqft", w: 8, h: 7, nos: 1, rate: 1050 },
    { section: "05 Shutter", name: "Shutter", attrs: "Laminate (1mm) · HDHMR 18mm", uom: "sqft", w: 8, h: 7, nos: 1, rate: 550 },
    { section: "07 Hardware", name: "Soft-close hinge", attrs: "Hettich · Onsys / clip-on", uom: "pc", qty: 12, rate: 320 },
    { section: "08 Handles", name: "G / J profile", attrs: "Aluminum · Anodised silver", uom: "rft", qty: 28, rate: 280 },
    { section: "12 Miscellaneous", name: "Edge banding", attrs: "2mm PVC, machine pressed", uom: "rmt", qty: 54, rate: 14 },
    { section: "10 Installation", name: "Wardrobe installation", attrs: "Full fitment", uom: "sqft", w: 8, h: 7, nos: 1, rate: 100 },
  ],
};

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

async function main() {
  if (process.argv.includes("--clear")) {
    await clear();
    console.log("Demo data removed.");
    return;
  }

  await clear();

  const sharma = await db.client.create({
    data: {
      name: "Mr. Sharma",
      phone: "+91 98200 11223",
      email: "sharma@example.com",
      address: "Villa 12, Palm Meadows, Bengaluru",
      notes: `${TAG} Repeat client — pays on time, decides quickly.`,
    },
  });
  const nair = await db.client.create({
    data: {
      name: "Nair Residency",
      phone: "+91 98450 66771",
      address: "Flat 7B, Kochi",
      notes: `${TAG} Negotiates hard on shutters.`,
    },
  });
  const kapoor = await db.client.create({
    data: {
      name: "Kapoor Interiors",
      phone: "+91 99100 44556",
      notes: `${TAG} Contractor — buys carcass only.`,
    },
  });

  await createQuote({
    qno: "QT-DEMO-001",
    clientId: sharma.id,
    projectType: "Full Home",
    site: "Villa 12 — kitchen + 3 vanities",
    issuedOn: daysAgo(64),
    status: "ACCEPTED",
    marginPct: 28,
    discountPct: 3,
    projectDays: 18,
    units: [KITCHEN, vanity(1), vanity(2), vanity(3)],
    withPriorRevision: true,
  });

  await createQuote({
    qno: "QT-DEMO-002",
    clientId: nair.id,
    projectType: "Kitchen",
    site: "Flat 7B — modular kitchen",
    issuedOn: daysAgo(31),
    status: "SENT",
    marginPct: 25,
    discountPct: 5,
    projectDays: 11,
    units: [KITCHEN],
  });

  await createQuote({
    qno: "QT-DEMO-003",
    clientId: kapoor.id,
    projectType: "Wardrobe",
    site: "Site office — 2 wardrobes",
    issuedOn: daysAgo(19),
    status: "REJECTED",
    marginPct: 30,
    discountPct: 0,
    projectDays: 4,
    units: [WARDROBE],
  });

  await createQuote({
    qno: "QT-DEMO-004",
    clientId: sharma.id,
    projectType: "Vanity",
    site: "Villa 12 — guest bath addition",
    issuedOn: daysAgo(3),
    status: "DRAFT",
    marginPct: 25,
    discountPct: 0,
    // One small vanity is a day and a half of workshop time, not four days.
    projectDays: 1.5,
    units: [vanity(4)],
  });

  const count = await db.quote.count({ where: { site: { startsWith: TAG } } });
  console.log(`Created ${count} demo quotations across 3 clients.`);
  console.log("Remove them later with: npm run db:demo -- --clear");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
