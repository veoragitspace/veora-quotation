/** Units of measure a line can be priced in. */
export const UNITS = [
  "sqft",
  "rft",
  "rmt",
  "sheet",
  "pc",
  "set",
  "mtr",
  "unit",
  "day",
  "trip",
  "job",
  "floor",
  "person",
  "lumpsum",
] as const;

export type Uom = (typeof UNITS)[number];

/** Only sqft lines derive their quantity from width × height × nos. */
export const AREA_UNIT: Uom = "sqft";

export function isUom(v: string): v is Uom {
  return (UNITS as readonly string[]).includes(v);
}
