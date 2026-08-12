/**
 * The starting rate library — 14 sections, ~80 items.
 *
 * These are realistic mid-2020s Indian workshop costs, but they are STARTING
 * POINTS, not your numbers. Overwrite them in Rates with your real purchase
 * costs; every edit is recorded in the rate history so you can see what moved.
 */

export interface SeedItem {
  name: string;
  attrs: Record<string, string>;
  unit: string;
  rate: number;
}

export interface SeedSection {
  num: string;
  name: string;
  unitDefault: string;
  columns: string[];
  items: SeedItem[];
}

export const SEED_SECTIONS: SeedSection[] = [
  {
    num: "01",
    name: "Mica",
    unitDefault: "sheet",
    columns: ["Brand", "Thickness", "Finish"],
    items: [
      { name: "Laminate 8×4", attrs: { Brand: "Merino", Thickness: "1mm", Finish: "Matt" }, unit: "sheet", rate: 1150 },
      { name: "Laminate 8×4", attrs: { Brand: "Merino", Thickness: "1mm", Finish: "Textured Wooden" }, unit: "sheet", rate: 1450 },
      { name: "Laminate 8×4", attrs: { Brand: "Greenlam", Thickness: "1mm", Finish: "Matt" }, unit: "sheet", rate: 1250 },
      { name: "Laminate 8×4", attrs: { Brand: "Greenlam", Thickness: "1.5mm", Finish: "Textured Wooden" }, unit: "sheet", rate: 1850 },
      { name: "Laminate 8×4", attrs: { Brand: "Century", Thickness: "1mm", Finish: "Suede / Matt" }, unit: "sheet", rate: 1100 },
      { name: "Laminate 8×4", attrs: { Brand: "Royale Touche", Thickness: "1mm", Finish: "Matt" }, unit: "sheet", rate: 1400 },
      { name: "Acrylic laminate 8×4", attrs: { Brand: "Merino (Acrylic+)", Thickness: "2mm", Finish: "Acrylic High Gloss" }, unit: "sheet", rate: 6500 },
      { name: "PU-coated laminate 8×4", attrs: { Brand: "Greenlam", Thickness: "1mm", Finish: "PU Duco look" }, unit: "sheet", rate: 2800 },
      { name: "Inner liner laminate 8×4", attrs: { Brand: "Any (economy)", Thickness: "0.8mm", Finish: "Matt White" }, unit: "sheet", rate: 650 },
    ],
  },
  {
    num: "02",
    name: "Board",
    unitDefault: "sqft",
    columns: ["Brand", "Type", "Thickness"],
    items: [
      { name: "Plywood", attrs: { Brand: "CenturyPly", Type: "BWP 710 (waterproof)", Thickness: "18mm" }, unit: "sqft", rate: 128 },
      { name: "Plywood", attrs: { Brand: "Greenply", Type: "MR grade", Thickness: "18mm" }, unit: "sqft", rate: 82 },
      { name: "HDHMR board", attrs: { Brand: "Action Tesa", Type: "HDHMR", Thickness: "18mm" }, unit: "sqft", rate: 78 },
      { name: "HDHMR board", attrs: { Brand: "Action Tesa", Type: "HDHMR", Thickness: "12mm" }, unit: "sqft", rate: 62 },
      { name: "MDF board", attrs: { Brand: "Greenpanel", Type: "Plain interior", Thickness: "18mm" }, unit: "sqft", rate: 52 },
      { name: "Particle board", attrs: { Brand: "Any", Type: "Pre-laminated", Thickness: "18mm" }, unit: "sqft", rate: 42 },
      { name: "Marine plywood", attrs: { Brand: "CenturyPly", Type: "Marine", Thickness: "12mm" }, unit: "sqft", rate: 96 },
    ],
  },
  {
    num: "03",
    name: "Aluminum Glass Shutter",
    unitDefault: "sqft",
    columns: ["Profile", "Glass"],
    items: [
      { name: "Glass shutter", attrs: { Profile: "Slim profile (anodised)", Glass: "Frosted" }, unit: "sqft", rate: 1650 },
      { name: "Glass shutter", attrs: { Profile: "Regular section", Glass: "Clear toughened" }, unit: "sqft", rate: 1250 },
      { name: "Glass shutter", attrs: { Profile: "Slim profile (black)", Glass: "Fluted" }, unit: "sqft", rate: 1850 },
      { name: "Louver shutter", attrs: { Profile: "Aluminum frame", Glass: "Aluminum louvers" }, unit: "sqft", rate: 1450 },
    ],
  },
  {
    num: "04",
    name: "Carcass",
    unitDefault: "sqft",
    columns: ["Core Material", "Inner Finish"],
    items: [
      { name: "Base / wall carcass", attrs: { "Core Material": "BWP ply 18mm", "Inner Finish": "0.8mm liner laminate" }, unit: "sqft", rate: 1250 },
      { name: "Base / wall carcass", attrs: { "Core Material": "HDHMR 18mm", "Inner Finish": "0.8mm liner laminate" }, unit: "sqft", rate: 1050 },
      { name: "Base / wall carcass", attrs: { "Core Material": "Pre-lam MDF", "Inner Finish": "Factory pre-lam" }, unit: "sqft", rate: 850 },
      { name: "Tall / loft carcass", attrs: { "Core Material": "Marine ply", "Inner Finish": "Liner laminate" }, unit: "sqft", rate: 1350 },
    ],
  },
  {
    num: "05",
    name: "Shutter",
    unitDefault: "sqft",
    columns: ["Finish", "Core"],
    items: [
      { name: "Shutter", attrs: { Finish: "Laminate (1mm)", Core: "HDHMR 18mm" }, unit: "sqft", rate: 550 },
      { name: "Shutter", attrs: { Finish: "Acrylic high-gloss", Core: "MDF 18mm" }, unit: "sqft", rate: 1150 },
      { name: "Shutter", attrs: { Finish: "PU paint (5-coat)", Core: "HDHMR 18mm" }, unit: "sqft", rate: 1650 },
      { name: "Shutter", attrs: { Finish: "Duco paint", Core: "MDF 18mm" }, unit: "sqft", rate: 1350 },
      { name: "Shutter", attrs: { Finish: "Membrane foil", Core: "MDF 18mm" }, unit: "sqft", rate: 750 },
      { name: "Shutter", attrs: { Finish: "Natural veneer + PU clear", Core: "BWP ply" }, unit: "sqft", rate: 1850 },
    ],
  },
  {
    num: "06",
    name: "Tall Unit",
    unitDefault: "unit",
    columns: ["Type", "Height"],
    items: [
      { name: "Pantry tall unit (6 shelves)", attrs: { Type: "Kitchen pantry", Height: "2100mm" }, unit: "unit", rate: 38000 },
      { name: "Appliance tower (OTG + MW)", attrs: { Type: "Kitchen appliance", Height: "2100mm" }, unit: "unit", rate: 45000 },
      { name: "Wardrobe tall (carcass+shutter)", attrs: { Type: "Wardrobe", Height: "2400mm" }, unit: "unit", rate: 32000 },
      { name: "Broom / utility unit", attrs: { Type: "Utility", Height: "2100mm" }, unit: "unit", rate: 22000 },
    ],
  },
  {
    num: "07",
    name: "Hardware",
    unitDefault: "pc",
    columns: ["Brand", "Type"],
    items: [
      { name: "Soft-close hinge", attrs: { Brand: "Hettich", Type: "Onsys / clip-on" }, unit: "pc", rate: 320 },
      { name: "Soft-close hinge", attrs: { Brand: "Hafele", Type: "Metalla SM" }, unit: "pc", rate: 360 },
      { name: "Soft-close hinge", attrs: { Brand: "Blum", Type: "Clip-top Blumotion" }, unit: "pc", rate: 520 },
      { name: 'Telescopic channel 18"', attrs: { Brand: "Ebco / Hettich", Type: "Ball-bearing, soft-close" }, unit: "set", rate: 480 },
      { name: "Tandem drawer box", attrs: { Brand: "Hettich", Type: "InnoTech Atira" }, unit: "set", rate: 3200 },
      { name: "Lift-up fitting", attrs: { Brand: "Blum", Type: "Aventos HF" }, unit: "set", rate: 12500 },
      { name: "SS wicker basket", attrs: { Brand: "Any (SS 304)", Type: "Plate / thali basket" }, unit: "pc", rate: 1850 },
      { name: "Bottle pull-out", attrs: { Brand: "Hafele", Type: "Soft-close" }, unit: "pc", rate: 3600 },
      { name: "Magic corner unit", attrs: { Brand: "Hafele", Type: "LH/RH" }, unit: "set", rate: 18500 },
      { name: "Detergent pull-out", attrs: { Brand: "Any", Type: "Under-sink" }, unit: "pc", rate: 4200 },
    ],
  },
  {
    num: "08",
    name: "Handles",
    unitDefault: "pc",
    columns: ["Type", "Finish / Size"],
    items: [
      { name: "C-handle", attrs: { Type: "SS", "Finish / Size": "8 inch" }, unit: "pc", rate: 180 },
      { name: "Pull handle", attrs: { Type: "Matte black", "Finish / Size": "12 inch" }, unit: "pc", rate: 420 },
      { name: "Knob", attrs: { Type: "Antique brass", "Finish / Size": "Round" }, unit: "pc", rate: 260 },
      { name: "G / J profile", attrs: { Type: "Aluminum", "Finish / Size": "Anodised silver" }, unit: "rft", rate: 280 },
      { name: "Gola profile", attrs: { Type: "Aluminum", "Finish / Size": "Champagne / black" }, unit: "rft", rate: 620 },
      { name: "Edge profile handle", attrs: { Type: "Aluminum", "Finish / Size": "Champagne" }, unit: "rft", rate: 380 },
    ],
  },
  {
    num: "09",
    name: "Lights & Adapter",
    unitDefault: "mtr",
    columns: ["Type", "Spec"],
    items: [
      { name: "LED strip", attrs: { Type: "2835 SMD", Spec: "Warm white, 120 LED/m" }, unit: "mtr", rate: 220 },
      { name: "COB strip", attrs: { Type: "COB dotless", Spec: "Warm white" }, unit: "mtr", rate: 380 },
      { name: "Profile light + diffuser", attrs: { Type: "Aluminum recessed", Spec: "With strip" }, unit: "mtr", rate: 520 },
      { name: "Driver / adapter", attrs: { Type: "60W 12V", Spec: "Branded" }, unit: "pc", rate: 750 },
      { name: "Hand-wave sensor", attrs: { Type: "IR sensor", Spec: "Cabinet" }, unit: "pc", rate: 950 },
      { name: "Spot light", attrs: { Type: "3W surface", Spec: "Warm white" }, unit: "pc", rate: 320 },
    ],
  },
  {
    num: "10",
    name: "Installation",
    unitDefault: "sqft",
    columns: ["Scope"],
    items: [
      { name: "Kitchen installation", attrs: { Scope: "Carcass + shutters + hardware" }, unit: "sqft", rate: 120 },
      { name: "Wardrobe installation", attrs: { Scope: "Full fitment" }, unit: "sqft", rate: 100 },
      { name: "Wall panel installation", attrs: { Scope: "On framework" }, unit: "sqft", rate: 80 },
      { name: "Carpenter (skilled)", attrs: { Scope: "Day rate" }, unit: "day", rate: 1400 },
      { name: "Site supervisor", attrs: { Scope: "Day rate" }, unit: "day", rate: 2500 },
    ],
  },
  {
    num: "11",
    name: "Porter / Transportation",
    unitDefault: "trip",
    columns: ["Type"],
    items: [
      { name: "Tempo (within city)", attrs: { Type: "Tata Ace / similar" }, unit: "trip", rate: 3500 },
      { name: "Truck (bulk / outstation base)", attrs: { Type: "14ft" }, unit: "trip", rate: 7500 },
      { name: "Porter loading-unloading", attrs: { Type: "Per person" }, unit: "person", rate: 600 },
      { name: "Floor carry charge (no lift)", attrs: { Type: "Per floor" }, unit: "floor", rate: 900 },
    ],
  },
  {
    num: "12",
    name: "Miscellaneous",
    unitDefault: "job",
    columns: ["Detail"],
    items: [
      { name: "Edge banding", attrs: { Detail: "2mm PVC, machine pressed" }, unit: "rmt", rate: 14 },
      { name: "Adhesive", attrs: { Detail: "Fevicol SH 30kg" }, unit: "pc", rate: 3400 },
      { name: "Silicone sealant", attrs: { Detail: "Per tube" }, unit: "pc", rate: 280 },
      { name: "Skirting / SS legs", attrs: { Detail: "Per running ft" }, unit: "rft", rate: 90 },
      { name: "Site cleaning", attrs: { Detail: "Post installation" }, unit: "job", rate: 1800 },
      { name: "Packing material", attrs: { Detail: "Foam + stretch wrap" }, unit: "job", rate: 2500 },
    ],
  },
  {
    num: "13",
    name: "Wall Panel",
    unitDefault: "sqft",
    columns: ["Type", "Finish"],
    items: [
      { name: "Fluted panel", attrs: { Type: "WPC / charcoal", Finish: "Walnut / teak" }, unit: "sqft", rate: 320 },
      { name: "Flat panel", attrs: { Type: "HDHMR + laminate", Finish: "Matt" }, unit: "sqft", rate: 380 },
      { name: "Veneer panel", attrs: { Type: "Ply + veneer", Finish: "PU clear coat" }, unit: "sqft", rate: 1250 },
      { name: "Upholstered panel", attrs: { Type: "Foam + fabric", Finish: "Suede / leatherette" }, unit: "sqft", rate: 950 },
      { name: "Mirror panel", attrs: { Type: "Bronze / grey mirror", Finish: "Beveled" }, unit: "sqft", rate: 850 },
      { name: "PU duco panel", attrs: { Type: "MDF grooved", Finish: "Duco spray" }, unit: "sqft", rate: 1150 },
    ],
  },
  {
    num: "14",
    name: "CNC",
    unitDefault: "sqft",
    columns: ["Operation"],
    items: [
      { name: "Panel cutting + routing", attrs: { Operation: "Nesting, per sqft of panel" }, unit: "sqft", rate: 45 },
      { name: "Jali / pattern cutting", attrs: { Operation: "MDF 12-18mm" }, unit: "sqft", rate: 380 },
      { name: "3D carving", attrs: { Operation: "Relief work" }, unit: "sqft", rate: 750 },
      { name: "Drilling + minifix boring", attrs: { Operation: "Per panel" }, unit: "pc", rate: 25 },
      { name: "Engraving / branding", attrs: { Operation: "Per job" }, unit: "job", rate: 550 },
    ],
  },
];

export const SEED_EXPENSES: { name: string; amount: number }[] = [
  { name: "Labour & wages", amount: 300000 },
  { name: "Factory rent", amount: 60000 },
  { name: "Electricity & power", amount: 30000 },
  { name: "Machine maintenance / EMI", amount: 40000 },
  { name: "Admin, phone, misc", amount: 20000 },
];
