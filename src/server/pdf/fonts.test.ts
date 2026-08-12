import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { amountInWords, fmt, fmt2, fmtPct } from "@/lib/money";
import { unitHeading } from "@/lib/project-types";
import { UNITS } from "@/lib/units";

/**
 * Glyph coverage for the PDF fonts.
 *
 * @react-pdf/renderer drops characters the font has no glyph for — silently, no
 * warning, no tofu box. That is how a "Round off -₹0.38" line shipped rendering
 * as "₹0.38", turning a negative into a positive on a document a client signs.
 *
 * So: every character the PDF layer can emit is asserted against the actual
 * cmap of every registered face. If a formatter starts producing a fancier
 * dash or symbol, this fails before anyone prints it.
 */

const FONT_DIR = path.join(process.cwd(), "src", "server", "pdf", "fonts");
const FACES = ["NotoSans-Regular.ttf", "NotoSans-Bold.ttf", "NotoSans-Italic.ttf"];

/** Read a TrueType format-4 cmap and report whether a codepoint maps to a glyph. */
function glyphIds(file: string): Set<number> {
  const buf = readFileSync(path.join(FONT_DIR, file));
  const tableCount = buf.readUInt16BE(4);

  let cmapOffset: number | null = null;
  for (let i = 0; i < tableCount; i++) {
    const rec = 12 + i * 16;
    if (buf.toString("ascii", rec, rec + 4) === "cmap") cmapOffset = buf.readUInt32BE(rec + 8);
  }
  if (cmapOffset === null) throw new Error(`${file} has no cmap table`);

  const subtableCount = buf.readUInt16BE(cmapOffset + 2);
  let best: number | null = null;
  for (let i = 0; i < subtableCount; i++) {
    const rec = cmapOffset + 4 + i * 8;
    const platform = buf.readUInt16BE(rec);
    const encoding = buf.readUInt16BE(rec + 2);
    const offset = buf.readUInt32BE(rec + 4);
    if ((platform === 3 && (encoding === 1 || encoding === 10)) || platform === 0) {
      best = cmapOffset + offset;
    }
  }
  if (best === null) throw new Error(`${file} has no Unicode cmap subtable`);
  if (buf.readUInt16BE(best) !== 4) throw new Error(`${file} uses an unsupported cmap format`);

  const segCountX2 = buf.readUInt16BE(best + 6);
  const segCount = segCountX2 / 2;
  const endBase = best + 14;
  const startBase = endBase + segCountX2 + 2;
  const deltaBase = startBase + segCountX2;
  const rangeBase = deltaBase + segCountX2;

  const covered = new Set<number>();
  for (let s = 0; s < segCount; s++) {
    const end = buf.readUInt16BE(endBase + s * 2);
    const start = buf.readUInt16BE(startBase + s * 2);
    if (start === 0xffff) continue;
    const delta = buf.readInt16BE(deltaBase + s * 2);
    const rangeOffset = buf.readUInt16BE(rangeBase + s * 2);

    for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
      let gid: number;
      if (rangeOffset === 0) {
        gid = (cp + delta) & 0xffff;
      } else {
        const gi = rangeBase + s * 2 + rangeOffset + (cp - start) * 2;
        if (gi + 1 >= buf.length) continue;
        gid = buf.readUInt16BE(gi);
        if (gid !== 0) gid = (gid + delta) & 0xffff;
      }
      if (gid !== 0) covered.add(cp);
    }
  }
  return covered;
}

/** Everything the PDF can put on a page, assembled from the real formatters. */
function charactersUsedByThePdf(): string {
  const sampleAmounts = [0, 1, -0.38, 1234.5, -12000, 98_706.25, 1_16_473, 12_34_56_789];

  return [
    // Formatted money, positive and negative, both precisions.
    ...sampleAmounts.map(fmt),
    ...sampleAmounts.map(fmt2),
    ...sampleAmounts.map((n) => fmtPct(n)),
    ...sampleAmounts.map(amountInWords),

    // Literal strings the document template emits.
    "QUOTATION",
    "INTERNAL COSTING",
    "INTERNAL COSTING SHEET — SHOWS YOUR COST AND MARGIN — DO NOT SEND TO CLIENT",
    "QUOTATION FOR",
    "PROJECT",
    "DESCRIPTION",
    "QTY",
    "RATE",
    "AMOUNT",
    "UNIT",
    "Subtotal",
    "Round off",
    "Grand total",
    "Materials",
    "COGS",
    "Markup (27.5%)",
    "Discount (4%)",
    "- ",
    "+ ",
    "Client subtotal",
    "…quoted to client as",
    "Net margin earned",
    "Amount in words: ",
    "TERMS & CONDITIONS",
    "INTERNAL NOTES",
    "Client acceptance (signature & date)",
    "For us",
    "Page 1 of 2",
    "GSTIN: 29ABCDE1234F1Z5",
    "Date: 8 Aug 2026",
    "Valid till: 23 Aug 2026",
    "Revision AA",
    "Workshop & project management (overhead recovery)",
    "4 days × ₹15,000/day of fixed cost · quoted to the client at ₹75,000.00",
    "12 ft × 2.5 ft × 1 nos",
    "1 item",
    "3 units",

    // Unit labels and headings built at runtime.
    ...UNITS,
    unitHeading("Vanity", "Master bath"),
    unitHeading("Tall / Storage Unit", "Pantry"),

    // Seeded catalogue text — the punctuation that actually appears in items.
    'Telescopic channel 18"',
    "Laminate 8×4 · Merino · 1mm · Matt",
    "G / J profile · Aluminum · Anodised silver",
    "BWP 710 (waterproof)",
    "Delivery in 4–6 weeks from design sign-off and advance.",
    "50% advance with order, 40% before dispatch, 10% on installation.",
    "Rates as per finalized drawings; site variations billed at actuals.",
  ].join("");
}

describe("PDF font glyph coverage", () => {
  const used = [...new Set([...charactersUsedByThePdf()])].sort();

  for (const face of FACES) {
    it(`${face} has a glyph for every character the PDF can emit`, () => {
      const covered = glyphIds(face);
      const missing = used.filter((ch) => {
        const cp = ch.codePointAt(0)!;
        // Line breaks and spaces are layout, not glyphs.
        if (cp === 0x0a || cp === 0x0d) return false;
        return !covered.has(cp);
      });

      expect(
        missing.map((c) => `${JSON.stringify(c)} (U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})`),
      ).toEqual([]);
    });
  }

  it("confirms the rupee sign is present — the reason these fonts are vendored", () => {
    for (const face of FACES) {
      expect(glyphIds(face).has(0x20b9)).toBe(true);
    }
  });

  it("catches the specific gap that shipped a wrong number: U+2212 MINUS SIGN", () => {
    // Noto Sans genuinely lacks it. This asserts the fact, so if a formatter is
    // ever changed to use it the coverage test above will fail loudly.
    expect(glyphIds("NotoSans-Regular.ttf").has(0x2212)).toBe(false);
    expect(fmt2(-0.38)).not.toContain("−");
    expect(fmt2(-0.38)).toBe("-₹0.38");
  });
});
