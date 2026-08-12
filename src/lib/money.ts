/**
 * Money and number helpers.
 *
 * Everything in the pricing engine works in plain `number` rupees. Values enter
 * from Prisma as Decimal and are converted once, at the DTO boundary. Rupee
 * amounts in this domain top out in the crores, far inside the 2^53 range where
 * doubles are exact for integers, and every monetary result is rounded to paise
 * as soon as it is produced — so no cent-drift accumulates.
 */

/** Coerce anything user-typed into a finite number. Empty/garbage becomes 0. */
export function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined) return 0;
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

/** Round to paise. The `+ EPSILON` nudge avoids 1.005 → 1.00 float artifacts. */
export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
}

/** Round to whole rupees — what printed documents actually use. */
export function round0(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(n) + Number.EPSILON);
}

/** Round a quantity to 3 places (areas like 2.415 sqft are real). */
export function round3(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(n) + Number.EPSILON) * 1000)) / 1000;
}

const INR_0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const INR_2 = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/*
 * Negatives print as -₹0.38, not ₹-0.38 — the sign belongs to the amount, not
 * to the currency, and a round-off line reading "₹-0.38" looks like a typo on
 * a document you are asking someone to sign.
 *
 * ASCII hyphen-minus, deliberately, not U+2212 MINUS SIGN. Noto Sans has no
 * U+2212 glyph, and @react-pdf/renderer drops missing glyphs silently — which
 * turned a negative amount into a positive-looking one on the PDF. See the
 * glyph-coverage test in src/server/pdf/fonts.test.ts.
 */
function signed(value: number, formatter: Intl.NumberFormat): string {
  const n = num(value);
  return (n < 0 ? "-₹" : "₹") + formatter.format(Math.abs(n));
}

/** ₹1,23,456 — whole rupees, Indian digit grouping. */
export function fmt(n: unknown): string {
  return signed(num(n), INR_0);
}

/** ₹1,23,456.00 — paise shown, for costing sheets and tax lines. */
export function fmt2(n: unknown): string {
  return signed(num(n), INR_2);
}

/** ₹28.4L / ₹1.2Cr — for dashboard tiles where precision is noise. */
export function fmtCompact(n: unknown): string {
  const v = num(n);
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${round2(abs / 1e7)}Cr`;
  if (abs >= 1e5) return `${sign}₹${round2(abs / 1e5)}L`;
  if (abs >= 1e3) return `${sign}₹${round0(abs / 1e3)}k`;
  return sign + "₹" + INR_0.format(abs);
}

/** 23.8% — one decimal, never NaN. */
export function fmtPct(n: unknown, digits = 1): string {
  const v = num(n);
  return `${v.toFixed(digits)}%`;
}

/**
 * Amount in words, Indian system — required on invoices in a lot of states and
 * generally expected on a quotation of any size.
 */
const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)];
  const o = ONES[n % 10];
  return o ? `${t} ${o}` : t;
}

export function amountInWords(value: number): string {
  const total = round0(num(value));
  if (total === 0) return "Rupees Zero Only";
  const sign = total < 0 ? "Minus " : "";
  let n = Math.abs(total);

  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1e3);
  n %= 1e3;
  const hundred = Math.floor(n / 100);
  const rest = n % 100;

  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigits(rest));

  return `${sign}Rupees ${parts.join(" ")} Only`;
}
