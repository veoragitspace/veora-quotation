import "server-only";
import path from "node:path";
import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { amountInWords, fmt, fmt2, fmtPct, num } from "@/lib/money";
import { unitHeading } from "@/lib/project-types";
import type { Totals } from "@/lib/pricing";
import type { QuoteDTO, QuoteRevisionDTO, SettingsDTO } from "@/server/dto";

/**
 * The real document.
 *
 * Noto Sans is registered rather than relying on the PDF standard fonts,
 * because Helvetica has no ₹ (U+20B9) glyph — every amount on an Indian
 * quotation would render as a blank box. The TTFs are vendored under
 * ./fonts and traced into the serverless bundle by next.config.ts.
 */

const FONT_DIR = path.join(process.cwd(), "src", "server", "pdf", "fonts");

Font.register({
  family: "NotoSans",
  fonts: [
    { src: path.join(FONT_DIR, "NotoSans-Regular.ttf"), fontWeight: 400 },
    { src: path.join(FONT_DIR, "NotoSans-Bold.ttf"), fontWeight: 700 },
    { src: path.join(FONT_DIR, "NotoSans-Italic.ttf"), fontWeight: 400, fontStyle: "italic" },
  ],
});

// Long descriptions break mid-word without this; the default hyphenation
// splits "Laminate" into fragments that read like typos.
Font.registerHyphenationCallback((word) => [word]);

const ACCENT = "#e50914";
const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";

const styles = StyleSheet.create({
  page: {
    fontFamily: "NotoSans",
    fontSize: 8.5,
    color: INK,
    paddingTop: 32,
    paddingBottom: 46,
    paddingHorizontal: 34,
    lineHeight: 1.4,
  },

  // header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 2,
    borderBottomColor: ACCENT,
    paddingBottom: 8,
    marginBottom: 10,
  },
  logo: { width: 96, maxHeight: 44, objectFit: "contain", marginBottom: 4 },
  companyName: { fontSize: 15, fontWeight: 700 },
  companyMeta: { fontSize: 7.5, color: MUTED, marginTop: 2 },
  docLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    color: ACCENT,
    letterSpacing: 1.2,
    textAlign: "right",
  },
  docNumber: { fontSize: 12, fontWeight: 700, textAlign: "right", marginTop: 1 },
  docMeta: { fontSize: 7.5, color: MUTED, textAlign: "right", marginTop: 2 },

  // parties
  partyRow: { flexDirection: "row", marginBottom: 10 },
  partyCol: { flex: 1, paddingRight: 12 },
  partyLabel: {
    fontSize: 6.5,
    fontWeight: 700,
    color: MUTED,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  partyName: { fontSize: 9.5, fontWeight: 700 },
  partyText: { fontSize: 8, color: MUTED },

  // unit block
  unitHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#f1f5f9",
    borderLeftWidth: 3,
    borderLeftColor: ACCENT,
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginTop: 8,
  },
  unitName: { fontSize: 9, fontWeight: 700 },

  // table
  tHead: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#94a3b8",
    paddingVertical: 3,
    paddingHorizontal: 4,
  },
  th: { fontSize: 6.5, fontWeight: 700, color: MUTED, letterSpacing: 0.6 },
  tRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: LINE,
    paddingVertical: 3.5,
    paddingHorizontal: 4,
  },
  cNum: { width: "5%" },
  cDesc: { width: "47%", paddingRight: 6 },
  cQty: { width: "14%", textAlign: "right", paddingRight: 6 },
  cRate: { width: "16%", textAlign: "right", paddingRight: 6 },
  cAmt: { width: "18%", textAlign: "right" },
  lineName: { fontWeight: 700 },
  lineSub: { fontSize: 7, color: MUTED },

  // totals
  totalsWrap: { flexDirection: "row", justifyContent: "flex-end", marginTop: 12 },
  totals: { width: "58%" },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2.5,
    borderBottomWidth: 0.5,
    borderBottomColor: LINE,
  },
  grandRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
    borderTopWidth: 1.5,
    borderTopColor: ACCENT,
    borderBottomWidth: 0,
    marginTop: 2,
  },
  grandLabel: { fontSize: 10, fontWeight: 700 },
  grandValue: { fontSize: 12, fontWeight: 700, color: ACCENT },

  words: {
    marginTop: 8,
    fontSize: 8,
    fontStyle: "italic",
    color: INK,
    backgroundColor: "#f8fafc",
    padding: 6,
  },

  terms: {
    marginTop: 12,
    borderWidth: 0.5,
    borderColor: LINE,
    backgroundColor: "#f8fafc",
    padding: 8,
  },
  termsTitle: { fontSize: 7.5, fontWeight: 700, letterSpacing: 0.6, marginBottom: 3 },
  termsBody: { fontSize: 7.5, color: MUTED, lineHeight: 1.5 },

  signRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 26 },
  signBox: { width: "40%" },
  signLine: { borderTopWidth: 0.5, borderTopColor: "#94a3b8", paddingTop: 3, marginTop: 26 },
  signLabel: { fontSize: 7, color: MUTED },

  footer: {
    position: "absolute",
    bottom: 22,
    left: 34,
    right: 34,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.5,
    borderTopColor: LINE,
    paddingTop: 5,
  },
  footerText: { fontSize: 6.5, color: MUTED },

  watermark: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: "#fef2f2",
    borderBottomWidth: 1,
    borderBottomColor: ACCENT,
    paddingVertical: 3,
    textAlign: "center",
  },
  watermarkText: { fontSize: 7, fontWeight: 700, color: ACCENT, letterSpacing: 1 },
});

export type PdfMode = "client" | "summary" | "internal";

export interface QuotationPdfProps {
  quote: QuoteDTO;
  revision: QuoteRevisionDTO;
  settings: SettingsDTO;
  totals: Totals;
  mode: PdfMode;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function TotalLine({
  label,
  value,
  bold,
  color,
}: {
  label: string;
  value: string;
  bold?: boolean;
  color?: string;
}) {
  return (
    <View style={styles.totalRow}>
      <Text style={bold ? { fontWeight: 700 } : { color: MUTED }}>{label}</Text>
      <Text style={{ fontWeight: bold ? 700 : 400, color: color ?? INK }}>{value}</Text>
    </View>
  );
}

export function QuotationPdf({ quote, revision, settings, totals, mode }: QuotationPdfProps) {
  const internal = mode === "internal";
  const companyLines = [
    [settings.addressLine, settings.city].filter(Boolean).join(", "),
    [settings.phone, settings.email].filter(Boolean).join(" · "),
    settings.gstin ? `GSTIN: ${settings.gstin}` : "",
    settings.website,
  ].filter(Boolean);

  return (
    <Document
      title={`${quote.qno ?? "Quotation"}${internal ? " (internal)" : ""}`}
      author={settings.companyName || "Veora Quotation"}
      subject={`${quote.projectType} — ${quote.site || quote.client?.name || ""}`}
      creator="Veora Quotation"
      producer="Veora Quotation"
    >
      <Page size="A4" style={styles.page}>
        {internal && (
          <View style={styles.watermark} fixed>
            <Text style={styles.watermarkText}>
              INTERNAL COSTING SHEET — SHOWS YOUR COST AND MARGIN — DO NOT SEND TO CLIENT
            </Text>
          </View>
        )}

        {/* letterhead */}
        <View style={[styles.header, internal ? { marginTop: 14 } : {}]}>
          <View style={{ flex: 1, paddingRight: 16 }}>
            {settings.logoDataUrl ? (
              // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image takes no alt
              <Image style={styles.logo} src={settings.logoDataUrl} />
            ) : null}
            {settings.companyName ? (
              <Text style={styles.companyName}>{settings.companyName}</Text>
            ) : null}
            {companyLines.map((l, i) => (
              <Text key={i} style={styles.companyMeta}>
                {l}
              </Text>
            ))}
          </View>
          <View>
            <Text style={styles.docLabel}>
              {internal ? "INTERNAL COSTING" : "QUOTATION"}
            </Text>
            <Text style={styles.docNumber}>{quote.qno ?? "DRAFT"}</Text>
            {quote.revisions.length > 1 && (
              <Text style={styles.docMeta}>Revision {revision.label}</Text>
            )}
            <Text style={styles.docMeta}>Date: {formatDate(quote.issuedOn)}</Text>
            {revision.validUntil && !internal && (
              <Text style={styles.docMeta}>Valid till: {formatDate(revision.validUntil)}</Text>
            )}
          </View>
        </View>

        {/* parties */}
        <View style={styles.partyRow}>
          <View style={styles.partyCol}>
            <Text style={styles.partyLabel}>QUOTATION FOR</Text>
            <Text style={styles.partyName}>{quote.client?.name ?? "—"}</Text>
            {quote.client?.phone ? (
              <Text style={styles.partyText}>{quote.client.phone}</Text>
            ) : null}
            {quote.client?.email ? (
              <Text style={styles.partyText}>{quote.client.email}</Text>
            ) : null}
            {quote.client?.address ? (
              <Text style={styles.partyText}>{quote.client.address}</Text>
            ) : null}
          </View>
          <View style={styles.partyCol}>
            <Text style={styles.partyLabel}>PROJECT</Text>
            <Text style={styles.partyName}>{quote.projectType || "—"}</Text>
            {quote.site ? <Text style={styles.partyText}>{quote.site}</Text> : null}
            <Text style={styles.partyText}>
              {revision.units.length} unit{revision.units.length === 1 ? "" : "s"}
            </Text>
          </View>
        </View>

        {/* body */}
        {mode === "summary" ? (
          <View>
            <View style={styles.tHead} fixed>
              <Text style={[styles.th, styles.cNum]}>#</Text>
              <Text style={[styles.th, { width: "77%" }]}>UNIT</Text>
              <Text style={[styles.th, styles.cAmt]}>AMOUNT</Text>
            </View>
            {revision.units.map((u, i) => (
              <View key={u.id} style={styles.tRow} wrap={false}>
                <Text style={[styles.cNum, { color: MUTED }]}>{i + 1}</Text>
                <View style={{ width: "77%", paddingRight: 6 }}>
                  <Text style={styles.lineName}>{unitHeading(u.type, u.name)}</Text>
                  <Text style={styles.lineSub}>
                    {u.lines.length} item{u.lines.length === 1 ? "" : "s"}
                  </Text>
                </View>
                <Text style={[styles.cAmt, { fontWeight: 700 }]}>
                  {fmt2(totals.units[i]?.clientTotal ?? 0)}
                </Text>
              </View>
            ))}
            {totals.overheadCharge > 0 && (
              <View style={styles.tRow} wrap={false}>
                <Text style={[styles.cNum, { color: MUTED }]}>
                  {revision.units.length + 1}
                </Text>
                <View style={{ width: "77%", paddingRight: 6 }}>
                  <Text style={styles.lineName}>{revision.overheadLabel}</Text>
                </View>
                <Text style={[styles.cAmt, { fontWeight: 700 }]}>
                  {fmt2(totals.overheadCharge)}
                </Text>
              </View>
            )}
          </View>
        ) : (
          revision.units.map((u, ui) => {
            const priced = totals.units[ui];
            return (
              <View key={u.id} break={ui > 0 && u.lines.length > 14}>
                <View style={styles.unitHeader} wrap={false}>
                  <Text style={styles.unitName}>{unitHeading(u.type, u.name)}</Text>
                  <Text style={styles.unitName}>
                    {fmt2(internal ? (priced?.costTotal ?? 0) : (priced?.clientTotal ?? 0))}
                  </Text>
                </View>

                <View style={styles.tHead}>
                  <Text style={[styles.th, styles.cNum]}>#</Text>
                  <Text style={[styles.th, styles.cDesc]}>DESCRIPTION</Text>
                  <Text style={[styles.th, styles.cQty]}>QTY</Text>
                  <Text style={[styles.th, styles.cRate]}>RATE</Text>
                  <Text style={[styles.th, styles.cAmt]}>AMOUNT</Text>
                </View>

                {u.lines.map((l, i) => {
                  const pl = priced?.lines[i];
                  const rate = internal ? l.rate : (pl?.clientRate ?? 0);
                  const amount = internal ? (pl?.costAmount ?? 0) : (pl?.clientAmount ?? 0);
                  const sub = [internal ? l.sectionLabel : "", l.attrsText, l.note]
                    .filter(Boolean)
                    .join(" · ");
                  const dims =
                    l.uom === "sqft" && l.widthFt && l.heightFt
                      ? `${l.widthFt} ft × ${l.heightFt} ft × ${l.nos ?? 1} nos`
                      : "";
                  return (
                    <View key={l.id} style={styles.tRow} wrap={false}>
                      <Text style={[styles.cNum, { color: MUTED }]}>{i + 1}</Text>
                      <View style={styles.cDesc}>
                        <Text style={styles.lineName}>{l.name}</Text>
                        {sub ? <Text style={styles.lineSub}>{sub}</Text> : null}
                        {dims ? <Text style={styles.lineSub}>{dims}</Text> : null}
                      </View>
                      <Text style={styles.cQty}>
                        {l.qty} {l.uom}
                      </Text>
                      <Text style={styles.cRate}>{fmt2(rate)}</Text>
                      <Text style={[styles.cAmt, { fontWeight: 700 }]}>{fmt2(amount)}</Text>
                    </View>
                  );
                })}
              </View>
            );
          })
        )}

        {/*
          The overhead allocation, quoted as its own line. Spreading it across
          every material rate is what makes a carcass appear to cost three
          times what it does; naming it keeps the rates defensible.
        */}
        {mode !== "summary" && totals.overheadCharge > 0 && (
          <View wrap={false}>
            <View style={styles.unitHeader}>
              <Text style={styles.unitName}>
                {internal
                  ? `${revision.overheadLabel} (overhead recovery)`
                  : revision.overheadLabel}
              </Text>
              <Text style={styles.unitName}>
                {fmt2(internal ? totals.overheadCost : totals.overheadCharge)}
              </Text>
            </View>
            {internal && (
              <Text style={[styles.lineSub, { paddingHorizontal: 6, paddingTop: 3 }]}>
                {num(revision.projectDays)} days × {fmt(totals.overheadPerDay)}/day of fixed
                cost · quoted to the client at {fmt2(totals.overheadCharge)}
              </Text>
            )}
          </View>
        )}

        {/* totals */}
        <View style={styles.totalsWrap} wrap={false}>
          <View style={styles.totals}>
            {internal ? (
              <>
                <TotalLine label="Materials" value={fmt2(totals.materials)} />
                <TotalLine
                  label={`Overheads (${num(revision.projectDays)}d × ${fmt(totals.overheadPerDay)})`}
                  value={fmt2(totals.overheadCost)}
                />
                <TotalLine
                  label="…quoted to client as"
                  value={fmt2(totals.overheadCharge)}
                />
                <TotalLine label="COGS" value={fmt2(totals.cogs)} bold />
                <TotalLine
                  label={`Markup (${num(revision.marginPct)}%)`}
                  value={`+ ${fmt2(totals.marginAmount)}`}
                />
                {num(revision.discountPct) > 0 && (
                  <TotalLine
                    label={`Discount (${num(revision.discountPct)}%)`}
                    value={`- ${fmt2(totals.discountAmount)}`}
                  />
                )}
                <TotalLine label="Client subtotal" value={fmt2(totals.subtotal)} />
                {revision.gstOn && (
                  <TotalLine
                    label={`GST (${num(revision.gstPct)}%)`}
                    value={fmt2(totals.gstAmount)}
                  />
                )}
                {totals.roundOff !== 0 && (
                  <TotalLine label="Round off" value={fmt2(totals.roundOff)} />
                )}
                <View style={styles.grandRow}>
                  <Text style={styles.grandLabel}>Grand total</Text>
                  <Text style={styles.grandValue}>{fmt(totals.grandTotal)}</Text>
                </View>
                <TotalLine
                  label="Net margin earned"
                  value={`${fmt(totals.netMargin)}  ·  ${fmtPct(totals.netMarginPct)}`}
                  bold
                  color={totals.netMargin >= 0 ? "#047857" : "#dc2626"}
                />
              </>
            ) : (
              <>
                <TotalLine label="Subtotal" value={fmt2(totals.subtotal)} />
                {revision.gstOn && (
                  <TotalLine
                    label={`GST @ ${num(revision.gstPct)}%`}
                    value={fmt2(totals.gstAmount)}
                  />
                )}
                {totals.roundOff !== 0 && (
                  <TotalLine label="Round off" value={fmt2(totals.roundOff)} />
                )}
                <View style={styles.grandRow}>
                  <Text style={styles.grandLabel}>Grand total</Text>
                  <Text style={styles.grandValue}>{fmt(totals.grandTotal)}</Text>
                </View>
              </>
            )}
          </View>
        </View>

        {!internal && (
          <>
            <Text style={styles.words}>
              Amount in words: {amountInWords(totals.grandTotal)}
            </Text>

            {revision.terms ? (
              <View style={styles.terms} wrap={false}>
                <Text style={styles.termsTitle}>TERMS &amp; CONDITIONS</Text>
                <Text style={styles.termsBody}>{revision.terms}</Text>
              </View>
            ) : null}

            <View style={styles.signRow} wrap={false}>
              <View style={styles.signBox}>
                <View style={styles.signLine}>
                  <Text style={styles.signLabel}>Client acceptance (signature &amp; date)</Text>
                </View>
              </View>
              <View style={styles.signBox}>
                <View style={styles.signLine}>
                  <Text style={styles.signLabel}>
                    For {settings.companyName || "us"}
                  </Text>
                </View>
              </View>
            </View>
          </>
        )}

        {internal && revision.notes ? (
          <View style={styles.terms} wrap={false}>
            <Text style={styles.termsTitle}>INTERNAL NOTES</Text>
            <Text style={styles.termsBody}>{revision.notes}</Text>
          </View>
        ) : null}

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            {internal
              ? "Internal document — not for circulation"
              : `${quote.qno ?? "Draft"}${
                  quote.revisions.length > 1 ? ` · Rev ${revision.label}` : ""
                }  ·  ${settings.companyName || ""}`}
          </Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}
