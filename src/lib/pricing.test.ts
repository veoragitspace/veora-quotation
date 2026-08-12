import { describe, expect, it } from "vitest";
import {
  computeTotals,
  deriveQty,
  markupForTargetMargin,
  revisionLabel,
  type PricingInputs,
} from "./pricing";
import { amountInWords, fmt, fmt2, fmtCompact, num, round2 } from "./money";
import { unitHeading } from "./project-types";

const base: PricingInputs = {
  units: [],
  projectDays: 0,
  overheadOn: true,
  overheadMonthly: 450_000,
  overheadDivisor: 30,
  marginPct: 25,
  discountPct: 0,
  gstOn: true,
  gstPct: 18,
};

const unit = (id: string, lines: [number, number][]) => ({
  id,
  lines: lines.map(([qty, rate], i) => ({ id: `${id}-${i}`, qty, rate })),
});

describe("computeTotals — cost build-up", () => {
  it("sums line amounts into materials", () => {
    const t = computeTotals({
      ...base,
      units: [unit("u1", [[10, 100], [2, 250]])],
    });
    expect(t.materials).toBe(1500);
  });

  it("allocates overhead as days × monthly ÷ divisor", () => {
    const t = computeTotals({ ...base, projectDays: 10, units: [unit("u1", [[1, 1000]])] });
    expect(t.overheadPerDay).toBe(15000); // 450000 / 30
    expect(t.overheadCost).toBe(150000);
    expect(t.cogs).toBe(151000);
  });

  it("charges no overhead when the toggle is off", () => {
    const t = computeTotals({
      ...base,
      overheadOn: false,
      projectDays: 10,
      units: [unit("u1", [[1, 1000]])],
    });
    expect(t.overheadCost).toBe(0);
    expect(t.cogs).toBe(1000);
  });

  it("falls back to a 30-day divisor rather than dividing by zero", () => {
    const t = computeTotals({ ...base, overheadDivisor: 0, projectDays: 1 });
    expect(t.overheadPerDay).toBe(15000);
    expect(Number.isFinite(t.overheadPerDay)).toBe(true);
  });

  it("treats negative project days as zero", () => {
    const t = computeTotals({ ...base, projectDays: -5, units: [unit("u1", [[1, 100]])] });
    expect(t.overheadCost).toBe(0);
  });
});

describe("computeTotals — margin, discount, GST", () => {
  it("applies margin as a markup on COGS", () => {
    const t = computeTotals({ ...base, overheadOn: false, units: [unit("u1", [[1, 1000]])] });
    expect(t.marginAmount).toBe(250);
    expect(t.sellBeforeDiscount).toBe(1250);
    expect(t.targetTaxable).toBe(1250);
  });

  it("discounts the marked-up price, not the cost", () => {
    const t = computeTotals({
      ...base,
      overheadOn: false,
      discountPct: 10,
      units: [unit("u1", [[1, 1000]])],
    });
    expect(t.discountAmount).toBe(125);
    expect(t.targetTaxable).toBe(1125);
  });

  it("charges GST on the printed subtotal", () => {
    const t = computeTotals({ ...base, overheadOn: false, units: [unit("u1", [[1, 1000]])] });
    expect(t.subtotal).toBe(1250);
    expect(t.gstAmount).toBe(225);
    expect(t.grandTotal).toBe(1475);
  });

  it("omits GST entirely when switched off", () => {
    const t = computeTotals({
      ...base,
      overheadOn: false,
      gstOn: false,
      units: [unit("u1", [[1, 1000]])],
    });
    expect(t.gstAmount).toBe(0);
    expect(t.grandTotal).toBe(t.subtotal);
  });

  it("reports margin as a share of revenue, not of cost", () => {
    // cost 1000, markup 25% -> sells for 1250. Margin on revenue = 250/1250 = 20%.
    const t = computeTotals({ ...base, overheadOn: false, units: [unit("u1", [[1, 1000]])] });
    expect(t.netMargin).toBe(250);
    expect(t.netMarginPct).toBe(20);
  });

  it("surfaces a loss as a negative margin rather than clamping", () => {
    const t = computeTotals({
      ...base,
      overheadOn: false,
      marginPct: 0,
      discountPct: 20,
      units: [unit("u1", [[1, 1000]])],
    });
    expect(t.netMargin).toBeLessThan(0);
    expect(t.netMarginPct).toBeLessThan(0);
  });
});

describe("computeTotals — the printed document reconciles", () => {
  it("makes line amounts sum exactly to each unit total", () => {
    const t = computeTotals({
      ...base,
      projectDays: 7,
      units: [
        unit("kitchen", [[24.5, 1250], [18.25, 550], [12, 320], [1, 18500]]),
        unit("vanity", [[6.75, 1350], [6.75, 1150], [4, 360]]),
      ],
    });
    for (const u of t.units) {
      const sum = round2(u.lines.reduce((a, l) => a + l.clientAmount, 0));
      expect(sum).toBe(u.clientTotal);
    }
  });

  it("makes unit totals plus the overhead line sum exactly to the subtotal", () => {
    const t = computeTotals({
      ...base,
      projectDays: 7,
      units: [
        unit("kitchen", [[24.5, 1250], [18.25, 550], [12, 320]]),
        unit("vanity", [[6.75, 1350], [4, 360]]),
      ],
    });
    const sum = round2(
      t.units.reduce((a, u) => a + u.clientTotal, 0) + t.overheadCharge,
    );
    expect(sum).toBe(t.subtotal);
  });

  it("bills whole rupees and shows the adjustment that gets there", () => {
    // 98,706.25 + 18% GST = 1,16,473.375 → billed as 1,16,473, off by −0.38.
    const t = computeTotals({
      ...base,
      projectDays: 4,
      units: [unit("u1", [[6, 1350], [4.5, 1650], [4, 360], [2, 420], [2, 280], [6, 100]])],
    });
    expect(t.subtotal).toBe(98_706.25);
    expect(t.gstAmount).toBe(17_767.13);
    expect(t.grandTotal).toBe(116_473);
    expect(t.roundOff).toBe(-0.38);
    // The printed figures must reconcile exactly.
    expect(round2(t.subtotal + t.gstAmount + t.roundOff)).toBe(t.grandTotal);
  });

  it("shows no round-off when the total is already whole rupees", () => {
    const t = computeTotals({ ...base, overheadOn: false, units: [unit("u1", [[1, 1000]])] });
    expect(t.roundOff).toBe(0);
    expect(t.grandTotal).toBe(1475);
  });

  it("keeps the rounding drift from the formula down to paise", () => {
    const t = computeTotals({
      ...base,
      projectDays: 13,
      marginPct: 27.5,
      discountPct: 3.5,
      units: [
        unit("a", [[24.5, 1250], [18.25, 550], [12, 320], [3, 14]]),
        unit("b", [[6.75, 1350], [6.75, 1150], [4, 360], [11.4, 45]]),
      ],
    });
    expect(Math.abs(t.roundingDelta)).toBeLessThan(1);
  });

  it("never shows the client the cost rate", () => {
    const t = computeTotals({ ...base, overheadOn: false, units: [unit("u1", [[1, 1000]])] });
    expect(t.units[0].lines[0].clientRate).toBe(1250);
    expect(t.units[0].lines[0].costAmount).toBe(1000);
  });

  it("quotes overhead as its own line instead of inflating the rates", () => {
    const withOh = computeTotals({ ...base, projectDays: 10, units: [unit("u1", [[1, 10000]])] });
    const withoutOh = computeTotals({
      ...base,
      overheadOn: false,
      units: [unit("u1", [[1, 10000]])],
    });

    // The material rate the client sees is identical either way — overhead
    // does not distort it. This is the whole point of the separate line.
    expect(withOh.units[0].lines[0].clientRate).toBe(
      withoutOh.units[0].lines[0].clientRate,
    );

    // The overhead still reaches the client, and still carries the markup.
    expect(withOh.overheadCharge).toBe(round2(150_000 * 1.25));
    expect(withoutOh.overheadCharge).toBe(0);
    expect(withOh.subtotal).toBe(round2(withoutOh.subtotal + withOh.overheadCharge));
    expect(withOh.netMargin).toBeGreaterThan(0);
  });

  it("splits the price without changing it", () => {
    const t = computeTotals({
      ...base,
      projectDays: 9,
      marginPct: 27.5,
      discountPct: 4,
      units: [unit("a", [[24.5, 1250], [12, 320]]), unit("b", [[6.75, 1350]])],
    });
    // materials × f + overhead × f must still be the formula's target total.
    expect(Math.abs(t.subtotal - t.targetTaxable)).toBeLessThan(1);
  });

  it("keeps the client factor a believable multiple of cost", () => {
    // 25% markup, no discount: rates are 1.25× cost however large the overhead.
    const t = computeTotals({ ...base, projectDays: 40, units: [unit("u1", [[1, 1000]])] });
    expect(t.clientFactor).toBe(1.25);
    expect(t.units[0].lines[0].clientRate).toBe(1250);
  });

  it("folds the discount into the rates and the overhead line alike", () => {
    const t = computeTotals({
      ...base,
      projectDays: 2,
      discountPct: 10,
      units: [unit("u1", [[1, 1000]])],
    });
    expect(t.clientFactor).toBe(1.125); // 1.25 × 0.9
    expect(t.units[0].lines[0].clientRate).toBe(1125);
    expect(t.overheadCharge).toBe(round2(30_000 * 1.125));
  });
});

describe("computeTotals — degenerate inputs", () => {
  it("returns zeroes for a quotation with no units", () => {
    const t = computeTotals({ ...base, overheadOn: false });
    expect(t.materials).toBe(0);
    expect(t.overheadCharge).toBe(0);
    expect(t.subtotal).toBe(0);
    expect(t.grandTotal).toBe(0);
    expect(t.netMarginPct).toBe(0);
  });

  it("still quotes an overhead-only job, with no materials to scale", () => {
    const t = computeTotals({ ...base, projectDays: 5, units: [] });
    expect(t.clientFactor).toBe(1.25);
    expect(t.cogs).toBe(75_000);
    // The whole price is the overhead line — previously this divided by zero.
    expect(t.overheadCharge).toBe(93_750);
    expect(t.subtotal).toBe(93_750);
    expect(Number.isNaN(t.subtotal)).toBe(false);
  });

  it("tolerates a unit with no lines", () => {
    const t = computeTotals({ ...base, overheadOn: false, units: [{ id: "empty", lines: [] }] });
    expect(t.units[0].clientTotal).toBe(0);
    expect(t.subtotal).toBe(0);
  });

  it("tolerates zero-quantity lines", () => {
    const t = computeTotals({
      ...base,
      overheadOn: false,
      units: [unit("u1", [[0, 1250], [2, 500]])],
    });
    expect(t.materials).toBe(1000);
    expect(t.units[0].lines[0].clientAmount).toBe(0);
  });
});

describe("deriveQty", () => {
  it("derives sqft quantity from width × height × nos", () => {
    expect(deriveQty("sqft", 2.5, 7, 3, 0)).toBe(52.5);
  });

  it("defaults nos to 1 when blank", () => {
    expect(deriveQty("sqft", 2, 4, "", 0)).toBe(8);
  });

  it("keeps the typed quantity when dimensions are incomplete", () => {
    expect(deriveQty("sqft", 2, 0, 1, 9)).toBe(9);
    expect(deriveQty("sqft", "", "", 1, 4.5)).toBe(4.5);
  });

  it("ignores dimensions for non-area units", () => {
    expect(deriveQty("pc", 10, 10, 10, 3)).toBe(3);
  });

  it("rounds derived areas to three places", () => {
    expect(deriveQty("sqft", 1.3333, 3, 1, 0)).toBe(4);
  });
});

describe("revisionLabel", () => {
  it("maps versions onto letters", () => {
    expect(revisionLabel(1)).toBe("A");
    expect(revisionLabel(2)).toBe("B");
    expect(revisionLabel(26)).toBe("Z");
    expect(revisionLabel(27)).toBe("AA");
    expect(revisionLabel(28)).toBe("AB");
  });

  it("clamps nonsense to A rather than throwing", () => {
    expect(revisionLabel(0)).toBe("A");
    expect(revisionLabel(-3)).toBe("A");
  });
});

describe("markupForTargetMargin", () => {
  it("converts a revenue margin into the markup that achieves it", () => {
    expect(markupForTargetMargin(20)).toBe(25);
    expect(markupForTargetMargin(50)).toBe(100);
  });

  it("round-trips through computeTotals", () => {
    const t = computeTotals({
      ...base,
      overheadOn: false,
      marginPct: markupForTargetMargin(30),
      units: [unit("u1", [[1, 1000]])],
    });
    expect(t.netMarginPct).toBeCloseTo(30, 1);
  });
});

describe("unitHeading", () => {
  it("prefixes the type when the name does not already say it", () => {
    expect(unitHeading("Vanity", "Master bath")).toBe("Vanity — Master bath");
  });

  it("does not stutter when the name already contains the type", () => {
    expect(unitHeading("Kitchen", "Kitchen — L shape")).toBe("Kitchen — L shape");
    expect(unitHeading("Vanity", "vanity 3")).toBe("vanity 3");
  });

  it("leaves generic units unprefixed", () => {
    expect(unitHeading("Other", "Loose furniture")).toBe("Loose furniture");
    expect(unitHeading("", "Loose furniture")).toBe("Loose furniture");
  });
});

describe("money helpers", () => {
  it("coerces junk to zero instead of NaN", () => {
    expect(num("")).toBe(0);
    expect(num("abc")).toBe(0);
    expect(num(null)).toBe(0);
    expect(num(undefined)).toBe(0);
    expect(num(NaN)).toBe(0);
    expect(num("12.5")).toBe(12.5);
  });

  it("rounds half away from zero at the paise boundary", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round2(2.675)).toBe(2.68);
  });

  it("groups rupees the Indian way", () => {
    expect(fmt(1234567)).toBe("₹12,34,567");
    expect(fmt2(1234.5)).toBe("₹1,234.50");
  });

  it("puts the minus sign before the rupee symbol, not after it", () => {
    expect(fmt2(-0.38)).toBe("-₹0.38");
    expect(fmt(-12000)).toBe("-₹12,000");
    expect(fmtCompact(-250000)).toBe("-₹2.5L");
  });

  it("abbreviates large amounts for dashboard tiles", () => {
    expect(fmtCompact(2840000)).toBe("₹28.4L");
    expect(fmtCompact(12000000)).toBe("₹1.2Cr");
    expect(fmtCompact(4500)).toBe("₹5k");
  });

  it("writes amounts in words the Indian way", () => {
    expect(amountInWords(0)).toBe("Rupees Zero Only");
    expect(amountInWords(1475)).toBe("Rupees One Thousand Four Hundred Seventy Five Only");
    expect(amountInWords(4382900)).toBe(
      "Rupees Forty Three Lakh Eighty Two Thousand Nine Hundred Only",
    );
    expect(amountInWords(10000000)).toBe("Rupees One Crore Only");
  });
});
