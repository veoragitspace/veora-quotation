import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { computeTotals } from "@/lib/pricing";
import { round2 } from "@/lib/money";
import {
  nextQuoteNumber,
  persistRevision,
  revisionPayloadSchema,
  type RevisionPayload,
} from "./revisions";
import { toRevisionDTO } from "./dto";

/**
 * Integration tests against a real PostgreSQL.
 *
 * These verify the things unit tests cannot: that Decimal columns round-trip
 * without drift, that derived quantities are recomputed server-side rather
 * than trusted from the payload, and that the stored totals a dashboard reads
 * agree with the engine that produced them.
 *
 * Start a database with `npm run db:local:fresh`, then `npm run db:migrate`.
 * Without DATABASE_URL the suite skips rather than fails.
 */

const connectionString = process.env.DATABASE_URL;
const describeIfDb = connectionString ? describe : describe.skip;

const db = connectionString
  ? new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  : (null as unknown as PrismaClient);

const OVERHEAD = { monthly: 450_000, divisor: 30 };
const MARKER = `vitest-${Date.now()}`;

describeIfDb("persistRevision", () => {
  let quoteId: string;
  let revisionId: string;
  let clientId: string;

  beforeAll(async () => {
    const client = await db.client.create({ data: { name: `${MARKER} client` } });
    clientId = client.id;

    const quote = await db.quote.create({
      data: { qno: `${MARKER}-Q1`, projectType: "Kitchen", clientId, site: `${MARKER} site` },
    });
    quoteId = quote.id;

    const revision = await db.quoteRevision.create({
      data: { quoteId, version: 1, overheadMonthly: OVERHEAD.monthly, overheadDivisor: 30 },
    });
    revisionId = revision.id;

    await db.quote.update({ where: { id: quoteId }, data: { currentRevisionId: revisionId } });
  });

  afterAll(async () => {
    if (!db) return;
    await db.quote.deleteMany({ where: { qno: { startsWith: MARKER } } });
    await db.client.deleteMany({ where: { name: { startsWith: MARKER } } });
    await db.counter.deleteMany({ where: { scope: { startsWith: "quote:99" } } });
    await db.$disconnect();
  });

  const payload = (): RevisionPayload => ({
    units: [
      {
        id: `${MARKER}-u1`,
        name: "Kitchen — L shape",
        type: "Kitchen",
        lines: [
          {
            id: `${MARKER}-l1`,
            catalogItemId: null,
            sectionLabel: "04 Carcass",
            name: "Base carcass",
            attrsText: "BWP ply 18mm",
            note: "",
            uom: "sqft",
            widthFt: 8,
            heightFt: 2.5,
            nos: 2,
            // Deliberately wrong: the server must recompute 8 × 2.5 × 2 = 40.
            qty: 999,
            rate: 1250,
          },
          {
            id: `${MARKER}-l2`,
            catalogItemId: null,
            sectionLabel: "07 Hardware",
            name: "Soft-close hinge",
            attrsText: "Hettich",
            note: "",
            uom: "pc",
            widthFt: null,
            heightFt: null,
            nos: null,
            qty: 14,
            rate: 320,
          },
        ],
      },
      {
        id: `${MARKER}-u2`,
        name: "Vanity 1",
        type: "Vanity",
        lines: [
          {
            id: `${MARKER}-l3`,
            catalogItemId: null,
            sectionLabel: "05 Shutter",
            name: "Shutter",
            attrsText: "PU paint",
            note: "wet area",
            uom: "sqft",
            widthFt: 3,
            heightFt: 2.25,
            nos: 1,
            qty: 0,
            rate: 1650,
          },
        ],
      },
    ],
    projectDays: 12,
    overheadOn: true,
    marginPct: 27.5,
    discountPct: 4,
    gstOn: true,
    gstPct: 18,
    terms: "50% advance.",
    notes: "internal note",
  });

  it("recomputes sqft quantities from dimensions, ignoring the submitted qty", async () => {
    const parsed = revisionPayloadSchema.parse(payload());
    await db.$transaction((tx) => persistRevision(tx, revisionId, parsed, OVERHEAD));

    const line = await db.quoteLine.findUnique({ where: { id: `${MARKER}-l1` } });
    expect(Number(line?.qty)).toBe(40); // 8 × 2.5 × 2, not the 999 that was sent
    expect(Number(line?.amount)).toBe(50_000); // 40 × 1250
  });

  it("derives quantity even when the submitted qty was zero", async () => {
    const line = await db.quoteLine.findUnique({ where: { id: `${MARKER}-l3` } });
    expect(Number(line?.qty)).toBe(6.75); // 3 × 2.25 × 1
  });

  it("leaves non-area quantities exactly as entered", async () => {
    const line = await db.quoteLine.findUnique({ where: { id: `${MARKER}-l2` } });
    expect(Number(line?.qty)).toBe(14);
    expect(Number(line?.amount)).toBe(4480);
  });

  it("stores totals that agree with the pricing engine", async () => {
    const revision = await db.quoteRevision.findUniqueOrThrow({ where: { id: revisionId } });
    const expected = computeTotals({
      units: [
        { id: "a", lines: [{ id: "1", qty: 40, rate: 1250 }, { id: "2", qty: 14, rate: 320 }] },
        { id: "b", lines: [{ id: "3", qty: 6.75, rate: 1650 }] },
      ],
      projectDays: 12,
      overheadOn: true,
      overheadMonthly: OVERHEAD.monthly,
      overheadDivisor: OVERHEAD.divisor,
      marginPct: 27.5,
      discountPct: 4,
      gstOn: true,
      gstPct: 18,
    });

    expect(Number(revision.materialsCost)).toBe(expected.materials);
    expect(Number(revision.overheadCost)).toBe(expected.overheadCost);
    expect(Number(revision.cogs)).toBe(expected.cogs);
    expect(Number(revision.taxableAmount)).toBe(expected.subtotal);
    expect(Number(revision.gstAmount)).toBe(expected.gstAmount);
    expect(Number(revision.grandTotal)).toBe(expected.grandTotal);
    expect(Number(revision.netMargin)).toBe(expected.netMargin);
    expect(Number(revision.overheadPerDay)).toBe(15_000);
  });

  it("keeps materials equal to the sum of the stored line amounts", async () => {
    const [revision, lines] = await Promise.all([
      db.quoteRevision.findUniqueOrThrow({ where: { id: revisionId } }),
      db.quoteLine.findMany({ where: { unitRef: { revisionId } } }),
    ]);
    const sum = round2(lines.reduce((a, l) => a + Number(l.amount), 0));
    expect(sum).toBe(Number(revision.materialsCost));
  });

  it("survives the Decimal round-trip without drift", async () => {
    const revision = await db.quoteRevision.findUniqueOrThrow({
      where: { id: revisionId },
      include: { units: { include: { lines: true } } },
    });
    const dto = toRevisionDTO(revision);

    // Totals recomputed on read must match the ones written on save.
    expect(dto.totals.grandTotal).toBe(Number(revision.grandTotal));
    expect(dto.totals.materials).toBe(Number(revision.materialsCost));
    expect(dto.marginPct).toBe(27.5);
    expect(dto.projectDays).toBe(12);
  });

  it("replaces units wholesale rather than accumulating them", async () => {
    const smaller = revisionPayloadSchema.parse({
      ...payload(),
      units: [payload().units[0]],
    });
    await db.$transaction((tx) => persistRevision(tx, revisionId, smaller, OVERHEAD));

    const units = await db.quoteUnit.findMany({ where: { revisionId } });
    expect(units).toHaveLength(1);

    const orphans = await db.quoteLine.findMany({ where: { id: `${MARKER}-l3` } });
    expect(orphans).toHaveLength(0);
  });

  it("preserves the order the units and lines were sent in", async () => {
    const parsed = revisionPayloadSchema.parse(payload());
    await db.$transaction((tx) => persistRevision(tx, revisionId, parsed, OVERHEAD));

    const revision = await db.quoteRevision.findUniqueOrThrow({
      where: { id: revisionId },
      include: { units: { include: { lines: true } } },
    });
    const dto = toRevisionDTO(revision);

    expect(dto.units.map((u) => u.name)).toEqual(["Kitchen — L shape", "Vanity 1"]);
    expect(dto.units[0].lines.map((l) => l.name)).toEqual(["Base carcass", "Soft-close hinge"]);
  });

  it("persists the client-facing overhead label", async () => {
    const named = revisionPayloadSchema.parse({
      ...payload(),
      overheadLabel: "Fabrication & site supervision",
    });
    await db.$transaction((tx) => persistRevision(tx, revisionId, named, OVERHEAD));

    const revision = await db.quoteRevision.findUniqueOrThrow({ where: { id: revisionId } });
    expect(revision.overheadLabel).toBe("Fabrication & site supervision");
  });

  it("falls back to a default rather than printing an unnamed amount", async () => {
    const blank = revisionPayloadSchema.parse({ ...payload(), overheadLabel: "   " });
    expect(blank.overheadLabel).toBe("Workshop & project management");
  });

  it("quotes overhead separately from the material rates", async () => {
    const parsed = revisionPayloadSchema.parse(payload());
    await db.$transaction((tx) => persistRevision(tx, revisionId, parsed, OVERHEAD));

    const revision = await db.quoteRevision.findUniqueOrThrow({
      where: { id: revisionId },
      include: { units: { include: { lines: true } } },
    });
    const dto = toRevisionDTO(revision);

    // 27.5% markup less 4% discount = 1.275 × 0.96 = 1.224
    expect(dto.totals.clientFactor).toBeCloseTo(1.224, 6);
    // The client rate is that multiple of cost — overhead is nowhere in it.
    const carcass = dto.units[0].lines[0];
    expect(dto.totals.units[0].lines[0].clientRate).toBe(round2(carcass.rate * 1.224));
    // …and the overhead reaches the client as its own charge instead.
    expect(dto.totals.overheadCharge).toBe(round2(dto.totals.overheadCost * 1.224));
    expect(Number(revision.taxableAmount)).toBe(dto.totals.subtotal);
  });

  it("charges no overhead when the toggle is off", async () => {
    const off = revisionPayloadSchema.parse({ ...payload(), overheadOn: false });
    await db.$transaction((tx) => persistRevision(tx, revisionId, off, OVERHEAD));

    const revision = await db.quoteRevision.findUniqueOrThrow({ where: { id: revisionId } });
    expect(Number(revision.overheadCost)).toBe(0);
    expect(Number(revision.cogs)).toBe(Number(revision.materialsCost));

    // Restore for any later test reading this revision.
    await db.$transaction((tx) =>
      persistRevision(tx, revisionId, revisionPayloadSchema.parse(payload()), OVERHEAD),
    );
  });
});

describeIfDb("payload validation", () => {
  afterAll(async () => {
    if (db) await db.$disconnect();
  });

  it("rejects a negative rate", () => {
    const bad = {
      units: [
        {
          id: "u",
          name: "U",
          type: "Other",
          lines: [{ id: "l", name: "X", uom: "pc", qty: 1, rate: -5 }],
        },
      ],
    };
    expect(() => revisionPayloadSchema.parse(bad)).toThrow();
  });

  it("rejects an unknown unit of measure", () => {
    const bad = {
      units: [
        {
          id: "u",
          name: "U",
          type: "Other",
          lines: [{ id: "l", name: "X", uom: "furlong", qty: 1, rate: 5 }],
        },
      ],
    };
    expect(() => revisionPayloadSchema.parse(bad)).toThrow();
  });

  it("rejects a discount over 100%", () => {
    expect(() => revisionPayloadSchema.parse({ units: [], discountPct: 140 })).toThrow();
  });

  it("applies sensible defaults to a bare payload", () => {
    const parsed = revisionPayloadSchema.parse({ units: [] });
    expect(parsed.marginPct).toBe(25);
    expect(parsed.gstPct).toBe(18);
    expect(parsed.gstOn).toBe(true);
    expect(parsed.projectDays).toBe(0);
  });
});

describeIfDb("nextQuoteNumber", () => {
  afterAll(async () => {
    if (db) {
      await db.counter.deleteMany({ where: { scope: "quote:9999" } });
      await db.$disconnect();
    }
  });

  it("increments and zero-pads within a year", async () => {
    await db.counter.deleteMany({ where: { scope: "quote:9999" } });

    const first = await db.$transaction((tx) => nextQuoteNumber(tx, "QT", 9999));
    const second = await db.$transaction((tx) => nextQuoteNumber(tx, "QT", 9999));

    expect(first).toBe("QT-9999-001");
    expect(second).toBe("QT-9999-002");
  });

  it("honours a custom prefix and falls back when it is blank", async () => {
    const custom = await db.$transaction((tx) => nextQuoteNumber(tx, "VEORA", 9999));
    expect(custom).toBe("VEORA-9999-003");

    const blank = await db.$transaction((tx) => nextQuoteNumber(tx, "", 9999));
    expect(blank).toBe("QT-9999-004");
  });
});
