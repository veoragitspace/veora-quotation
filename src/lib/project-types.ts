/**
 * Workshop domain knowledge: what each kind of job is made of.
 *
 * `suggest` reorders the item picker so the sections you actually need for that
 * job float to the top. `CHECKLIST` drives the build checklist — the thing that
 * stops a kitchen going out the door without edge banding costed in.
 *
 * Section numbers here refer to Section.num in the rate master.
 */

export const PROJECT_TYPES = [
  { id: "Kitchen", suggest: ["04", "05", "01", "07", "08", "03", "06", "09", "10", "11"] },
  { id: "Vanity", suggest: ["04", "05", "01", "07", "08", "14", "10"] },
  { id: "Wardrobe", suggest: ["04", "05", "01", "07", "08", "09", "10"] },
  { id: "TV Unit", suggest: ["13", "02", "14", "09", "10"] },
  { id: "Wall Paneling", suggest: ["13", "14", "10"] },
  { id: "Tall / Storage Unit", suggest: ["06", "04", "05", "07", "10"] },
  { id: "Full Home", suggest: [] },
  { id: "Other", suggest: [] },
] as const;

export type ProjectTypeId = (typeof PROJECT_TYPES)[number]["id"];

export const PROJECT_TYPE_IDS: readonly string[] = PROJECT_TYPES.map((p) => p.id);

export function suggestedSections(projectType: string | null | undefined): readonly string[] {
  const t = PROJECT_TYPES.find((p) => p.id === projectType);
  return t ? t.suggest : [];
}

export interface ChecklistRow {
  /** Section.num this row is satisfied by. */
  sec: string;
  label: string;
  /** Shown only while the row is still outstanding. */
  tip?: string;
  /** Optional rows never count towards "essentials pending". */
  optional?: boolean;
}

export const CHECKLIST: Record<string, ChecklistRow[]> = {
  Kitchen: [
    { sec: "04", label: "Carcass", tip: "BWP ply near sink runs; HDHMR fine for dry areas" },
    { sec: "02", label: "Board — panels, skirting, fillers", tip: "Kitchens always consume extra board" },
    { sec: "05", label: "Shutters", tip: "Laminate = budget · Acrylic / PU = premium" },
    { sec: "01", label: "Mica / laminate sheets", tip: "1mm outside + 0.8mm liner inside" },
    { sec: "07", label: "Hardware", tip: "≈2 hinges per shutter · 1 channel set per drawer" },
    { sec: "08", label: "Handles / profile", tip: "Gola profile for handle-less kitchens" },
    { sec: "12", label: "Edge banding & consumables", tip: "2mm PVC on every visible edge" },
    { sec: "10", label: "Installation" },
    { sec: "11", label: "Transport" },
    { sec: "03", label: "Glass shutters", optional: true },
    { sec: "06", label: "Tall unit / pantry", optional: true },
    { sec: "09", label: "Lights", optional: true },
    { sec: "14", label: "CNC — grooves, jali", optional: true },
  ],
  Vanity: [
    { sec: "04", label: "Carcass", tip: "Wet area — Marine / BWP ply only, never plain MDF" },
    { sec: "05", label: "Shutters", tip: "PU / acrylic resist moisture better than plain laminate" },
    { sec: "01", label: "Mica / finish sheets" },
    { sec: "07", label: "Hardware", tip: "SS-304 hinges for bathrooms — rust-proof" },
    { sec: "08", label: "Handles" },
    { sec: "12", label: "Edge banding & silicone", tip: "Seal every cut edge against water" },
    { sec: "10", label: "Installation" },
    { sec: "11", label: "Transport" },
    { sec: "14", label: "CNC — fluted / jali front", optional: true },
    { sec: "09", label: "Mirror lights", optional: true },
  ],
  Wardrobe: [
    { sec: "04", label: "Carcass", tip: "HDHMR / ply body; lofts in ply" },
    { sec: "05", label: "Shutters" },
    { sec: "01", label: "Mica / laminate sheets" },
    { sec: "07", label: "Hardware", tip: "Hinges, channels, hanger rods" },
    { sec: "08", label: "Handles / profile" },
    { sec: "12", label: "Edge banding & consumables" },
    { sec: "10", label: "Installation" },
    { sec: "11", label: "Transport" },
    { sec: "09", label: "Wardrobe lights", optional: true },
    { sec: "03", label: "Glass shutters", optional: true },
  ],
  "TV Unit": [
    { sec: "13", label: "Wall panel", tip: "Fluted / laminate panel behind the TV" },
    { sec: "02", label: "Board — base unit, ledges" },
    { sec: "10", label: "Installation" },
    { sec: "11", label: "Transport" },
    { sec: "05", label: "Shutters / drawer fronts", optional: true },
    { sec: "07", label: "Hardware", optional: true },
    { sec: "09", label: "Lights", tip: "Profile light behind panel lifts the look", optional: true },
    { sec: "14", label: "CNC — grooves, patterns", optional: true },
  ],
  "Wall Paneling": [
    { sec: "13", label: "Wall panel" },
    { sec: "02", label: "Framework board", tip: "Batten / base framework behind panels" },
    { sec: "10", label: "Installation" },
    { sec: "11", label: "Transport" },
    { sec: "14", label: "CNC work", optional: true },
    { sec: "09", label: "Lights", optional: true },
  ],
  "Tall / Storage Unit": [
    { sec: "06", label: "Tall unit (ready rate)", tip: "OR itemise it as carcass + shutter below" },
    { sec: "07", label: "Hardware" },
    { sec: "08", label: "Handles" },
    { sec: "10", label: "Installation" },
    { sec: "11", label: "Transport" },
    { sec: "04", label: "Carcass (if itemised)", optional: true },
    { sec: "05", label: "Shutters (if itemised)", optional: true },
  ],
};

/**
 * How a unit is titled on the document.
 *
 * Prefixing the type is useful ("Vanity — Master bath") but reads as a stutter
 * when the name already says it — "Kitchen — Kitchen — L shape". So the prefix
 * is dropped whenever the name already mentions the type.
 */
export function unitHeading(type: string, name: string): string {
  const clean = name.trim();
  if (!type || type === "Other") return clean;
  if (clean.toLowerCase().includes(type.toLowerCase())) return clean;
  return `${type} — ${clean}`;
}

export const DEFAULT_TERMS = [
  "1. 50% advance with order, 40% before dispatch, 10% on installation.",
  "2. Quote valid for 15 days from date of issue.",
  "3. Delivery in 4–6 weeks from design sign-off and advance.",
  "4. Civil, plumbing, electrical points and appliances not included unless listed.",
  "5. Rates as per finalized drawings; site variations billed at actuals.",
].join("\n");
