/**
 * Short client-side identifier for units and lines.
 *
 * These ids are generated in the browser and become the real primary keys when
 * the revision saves, which is what lets the builder stay responsive without
 * round-tripping for every added line. Collision risk across a single
 * quotation's few hundred rows is negligible.
 */
export function uid(): string {
  return (
    Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
  );
}
