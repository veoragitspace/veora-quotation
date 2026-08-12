import "dotenv/config";
import { SignJWT } from "jose";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

/**
 * End-to-end smoke test against a running server.
 *
 *   npm run build && npm start &     # or npm run dev
 *   npm run smoke
 *
 * Signs a session cookie directly rather than driving the login form, so this
 * stays a check of the pages and the PDF pipeline rather than of the browser.
 * Anonymous redirects are checked separately, without the cookie.
 */

// Same default as the browser check, so `npm run verify` hits one server.
const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const connectionString = process.env.DATABASE_URL;
const secret = process.env.AUTH_SECRET;

if (!connectionString || !secret) {
  console.error("DATABASE_URL and AUTH_SECRET must be set.");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

let failures = 0;
let checks = 0;

function check(name: string, passed: boolean, detail = "") {
  checks++;
  if (passed) {
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  const user = await db.user.findFirst();
  if (!user) {
    console.error("No user in the database. Run the seed with SEED_ADMIN_* set first.");
    process.exit(1);
  }

  const token = await new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(new TextEncoder().encode(secret));

  const cookie = `veora_session=${token}`;
  const auth = (path: string) =>
    fetch(BASE + path, { headers: { cookie }, redirect: "manual" });

  console.log(`\nSmoke test against ${BASE}\n`);

  // ── anonymous access ───────────────────────────────────────────────────
  console.log("Auth");
  for (const path of ["/", "/quotes", "/rates", "/expenses", "/clients", "/settings"]) {
    const res = await fetch(BASE + path, { redirect: "manual" });
    const location = res.headers.get("location") ?? "";
    check(
      `anonymous ${path} redirects to /login`,
      res.status >= 300 && res.status < 400 && location.includes("/login"),
      `got ${res.status} ${location}`,
    );
  }

  const pdfAnon = await fetch(`${BASE}/api/quotes/x/pdf`, { redirect: "manual" });
  check(
    "anonymous PDF request is refused",
    pdfAnon.status === 401 || (pdfAnon.status >= 300 && pdfAnon.status < 400),
    `got ${pdfAnon.status}`,
  );

  const badCookie = await fetch(BASE + "/", {
    headers: { cookie: "veora_session=not.a.real.token" },
    redirect: "manual",
  });
  check(
    "forged session cookie is rejected",
    badCookie.status >= 300 && badCookie.status < 400,
    `got ${badCookie.status}`,
  );

  // ── pages ──────────────────────────────────────────────────────────────
  console.log("\nPages");
  const pages: [string, string][] = [
    ["/", "Dashboard"],
    ["/quotes", "Quotations"],
    ["/quotes/new", "What are you building"],
    ["/rates", "cost library"],
    ["/expenses", "Fixed expenses"],
    ["/clients", "Clients"],
    ["/settings", "Settings"],
  ];

  for (const [path, expect] of pages) {
    const res = await auth(path);
    const body = res.status === 200 ? await res.text() : "";
    check(
      `GET ${path}`,
      res.status === 200 && body.includes(expect),
      res.status !== 200 ? `status ${res.status}` : `missing “${expect}”`,
    );
  }

  // ── a real quotation ───────────────────────────────────────────────────
  console.log("\nQuotation");
  // Any quotation with a revision will do. A freshly cleared workspace has
  // none, and that is a valid state — not a failure.
  const quote = await db.quote.findFirst({
    where: { revisions: { some: {} } },
    include: { revisions: { orderBy: { version: "desc" } } },
    orderBy: { createdAt: "asc" },
  });
  if (!quote) {
    console.log("  · no quotations in the database — quotation and PDF checks skipped");
    console.log("    (add sample data with `npm run db:demo`, or build one in the app)");
  } else {
    const res = await auth(`/quotes/${quote.id}`);
    const body = res.status === 200 ? await res.text() : "";
    check(`GET /quotes/${quote.qno}`, res.status === 200, `status ${res.status}`);
    check(
      "builder renders the quotation number",
      quote.qno ? body.includes(quote.qno) : body.includes("Draft"),
    );
    check("builder renders the costing panel", body.includes("Costing"));

    if (quote.revisions.length > 1) {
      check("revision history is shown", body.includes("Revision history"));
      const older = quote.revisions[quote.revisions.length - 1];
      const olderRes = await auth(`/quotes/${quote.id}?revision=${older.id}`);
      check("older revision opens", olderRes.status === 200, `status ${olderRes.status}`);
    }

    // ── PDF ──────────────────────────────────────────────────────────────
    console.log("\nPDF");
    for (const mode of ["client", "summary", "internal"] as const) {
      const pdf = await auth(`/api/quotes/${quote.id}/pdf?mode=${mode}`);
      if (pdf.status !== 200) {
        check(`PDF (${mode})`, false, `status ${pdf.status}`);
        continue;
      }
      const buf = Buffer.from(await pdf.arrayBuffer());
      const header = buf.subarray(0, 5).toString("latin1");
      const trailer = buf.subarray(-1024).toString("latin1");
      const type = pdf.headers.get("content-type") ?? "";
      const disposition = pdf.headers.get("content-disposition") ?? "";

      check(`PDF (${mode}) is a valid PDF`, header === "%PDF-", `header was ${header}`);
      check(`PDF (${mode}) served as application/pdf`, type.includes("application/pdf"));
      check(
        `PDF (${mode}) downloads with a filename`,
        disposition.includes("attachment") && disposition.includes(".pdf"),
      );
      check(`PDF (${mode}) is complete`, trailer.includes("%%EOF"));
      check(`PDF (${mode}) has real content`, buf.length > 12_000, `${buf.length} bytes`);
      check(
        `PDF (${mode}) embeds NotoSans for the ₹ glyph`,
        buf.toString("latin1").includes("NotoSans"),
      );
    }

    // Text inside a PDF is compressed and encoded as font-subset glyph ids, so
    // grepping the bytes for words proves nothing. What can be asserted is that
    // the three modes are genuinely different documents — the internal sheet
    // carries a warning banner and cost columns the client copy does not.
    const [clientPdf, internalPdf, summaryPdf] = await Promise.all(
      (["client", "internal", "summary"] as const).map(async (m) =>
        Buffer.from(await (await auth(`/api/quotes/${quote.id}/pdf?mode=${m}`)).arrayBuffer()),
      ),
    );
    check("internal PDF differs from the client copy", !clientPdf.equals(internalPdf));
    check("summary PDF differs from the client copy", !clientPdf.equals(summaryPdf));
    check(
      "summary PDF is shorter than the itemised copy",
      summaryPdf.length < clientPdf.length,
      `${summaryPdf.length} vs ${clientPdf.length}`,
    );
  }

  // ── 404 ────────────────────────────────────────────────────────────────
  console.log("\nErrors");
  const missing = await auth("/quotes/does-not-exist");
  check("unknown quotation returns 404", missing.status === 404, `status ${missing.status}`);

  const missingPdf = await auth("/api/quotes/does-not-exist/pdf");
  check("unknown PDF returns 404", missingPdf.status === 404, `status ${missingPdf.status}`);

  console.log(
    `\n${failures === 0 ? "PASS" : "FAIL"} — ${checks - failures}/${checks} checks passed\n`,
  );
  if (failures > 0) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error("\nSmoke test crashed:\n", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
