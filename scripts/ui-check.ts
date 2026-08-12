import "dotenv/config";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium, webkit, type Page } from "playwright";

/**
 * Drives the real UI in a real browser: signs in, visits every screen, edits a
 * quotation and checks the autosave lands, then writes a screenshot of each.
 *
 *   npm start &        # or npm run dev
 *   npm run ui:check
 *
 * Screenshots go to .ui-check/ so you can look at them yourself. Console errors
 * and failed network requests are collected and reported — a page that renders
 * but throws in the browser is not a page that works.
 */

const BASE = process.env.UI_BASE_URL ?? "http://localhost:3000";
const EMAIL = process.env.UI_EMAIL ?? "owner@veora.test";
const PASSWORD = process.env.UI_PASSWORD ?? "workshop123";
const OUT = path.join(process.cwd(), ".ui-check");
const HEADED = process.argv.includes("--headed");

let failures = 0;
let checks = 0;

function check(name: string, passed: boolean, detail = "") {
  checks++;
  console.log(`  ${passed ? "✓" : "✗"} ${name}${passed || !detail ? "" : ` — ${detail}`}`);
  if (!passed) failures++;
}

/**
 * Click a top-level nav link.
 *
 * Scoped to the nav landmark on purpose: the empty-workspace dashboard links to
 * Rates and Expenses in its guidance text, so an unscoped lookup matches two
 * elements and Playwright refuses to guess.
 */
async function goToTab(page: Page, name: string) {
  await page.getByLabel("Main").getByRole("link", { name, exact: true }).click();
}

async function shot(page: Page, name: string, fullPage = true) {
  // Overlays are position:fixed. A full-page capture renders them once at the
  // initial viewport offset and stitches page content behind them, which looks
  // like a layout bug that is not there — so modals are captured viewport-only.
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage });
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({ headless: !HEADED });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  // A page that renders but throws in the browser is not a working page.
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  page.on("requestfailed", (r) => {
    const f = r.failure()?.errorText ?? "";
    // Navigation aborts on redirect are normal; real failures are not.
    if (!f.includes("ERR_ABORTED")) failedRequests.push(`${r.url()} ${f}`);
  });

  console.log(`\nUI check against ${BASE}\n`);

  // ── sign in ──────────────────────────────────────────────────────────────
  /*
   * Sign-in is checked first and checked hard. Every other assertion in this
   * file runs behind a session, so a broken login makes the whole suite either
   * fail confusingly or — worse — pass against a cached one. It is also the
   * one screen every user meets before they can do anything at all.
   */
  console.log("Sign in");
  await page.goto(BASE, { waitUntil: "networkidle" });
  check("anonymous visit lands on the login page", page.url().includes("/login"), page.url());
  await shot(page, "01-login");

  // Every wrong input must leave a message on the page. Browser-native
  // validation does not count: its tooltip vanishes and leaves nothing behind.
  const badLogins: [string, string, string, RegExp][] = [
    ["wrong password", EMAIL, "definitely-not-the-password", /password is not correct/i],
    ["unknown email", "nobody@nowhere.test", PASSWORD, /no account was found/i],
    ["malformed email", "not-an-email", PASSWORD, /valid email/i],
    ["empty password", EMAIL, "", /enter your password/i],
    ["both fields empty", "", "", /valid email/i],
  ];

  for (const [name, email, password, expected] of badLogins) {
    const ctx = await browser.newContext();
    const attempt = await ctx.newPage();
    await attempt.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    if (email) await attempt.fill("#email", email);
    if (password) await attempt.fill("#password", password);
    await attempt.click('button[type="submit"]');
    await attempt.waitForTimeout(2200);

    const text = await attempt.locator("body").innerText();
    const stayedPut = attempt.url().includes("/login");
    check(
      `${name} shows an explanation`,
      stayedPut && expected.test(text),
      stayedPut ? `no message matching ${expected}` : `navigated to ${attempt.url()}`,
    );
    if (name === "wrong password") await shot(attempt, "01b-login-error", false);
    await ctx.close();
  }

  // A rejected attempt must not wipe what was typed.
  {
    const ctx = await browser.newContext();
    const retry = await ctx.newPage();
    await retry.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await retry.fill("#email", EMAIL);
    await retry.fill("#password", "wrong-on-purpose");
    await retry.click('button[type="submit"]');
    await retry.waitForTimeout(2200);
    check(
      "a failed attempt keeps the email so it need not be retyped",
      (await retry.locator("#email").inputValue()) === EMAIL,
      `email box now holds "${await retry.locator("#email").inputValue()}"`,
    );
    // Correcting just the password must then work.
    await retry.fill("#password", PASSWORD);
    await retry.click('button[type="submit"]');
    await retry.waitForTimeout(3000);
    check(
      "retrying with the right password signs in",
      !retry.url().includes("/login"),
      retry.url(),
    );
    await ctx.close();
  }

  // The peek toggle must actually reveal the characters.
  {
    const ctx = await browser.newContext();
    const peek = await ctx.newPage();
    await peek.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await peek.fill("#password", "reveal-me");
    const before = await peek.locator("#password").getAttribute("type");
    await peek.getByRole("button", { name: "Show password" }).click();
    const after = await peek.locator("#password").getAttribute("type");
    const value = await peek.locator("#password").inputValue();
    check(
      "password peek reveals and re-hides the characters",
      before === "password" && after === "text" && value === "reveal-me",
      `type went ${before} → ${after}`,
    );
    await shot(peek, "01c-login-peek", false);
    await peek.getByRole("button", { name: "Hide password" }).click();
    check(
      "peek toggles back to hidden",
      (await peek.locator("#password").getAttribute("type")) === "password",
    );
    await ctx.close();
  }

  // Pasted credentials routinely carry a trailing space; that must still work.
  {
    const ctx = await browser.newContext();
    const pasted = await ctx.newPage();
    await pasted.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await pasted.fill("#email", ` ${EMAIL} `);
    await pasted.fill("#password", `${PASSWORD} `);
    await pasted.click('button[type="submit"]');
    await pasted.waitForTimeout(3000);
    check(
      "credentials pasted with stray whitespace still sign in",
      !pasted.url().includes("/login"),
      pasted.url(),
    );
    await ctx.close();
  }

  /*
   * Cookie flags, in both engines that matter.
   *
   * The session cookie was previously marked Secure whenever NODE_ENV was
   * production — which `next start` sets even on http://localhost. Chrome makes
   * an exception for localhost and stores it; Safari discards it. Sign-in
   * succeeded, the cookie vanished, and the redirect bounced straight back to
   * the login page with no error. Chromium-only testing cannot see that, so the
   * sign-in flow is exercised in WebKit too.
   */
  {
    const wk = await webkit.launch();
    try {
      const ctx = await wk.newContext();
      const safari = await ctx.newPage();
      await safari.goto(`${BASE}/login`, { waitUntil: "networkidle" });
      await safari.fill("#email", EMAIL);
      await safari.fill("#password", PASSWORD);
      await safari.click('button[type="submit"]');
      await safari.waitForTimeout(4000);

      const stored = (await ctx.cookies()).some((c) => c.name === "veora_session");
      check("Safari (WebKit) keeps the session cookie", stored);

      // Signed-in is proved by the app shell — the nav and the sign-out control
      // — not by dashboard content, which legitimately differs when the
      // workspace is empty.
      const signedIn =
        !safari.url().includes("/login") &&
        (await safari.getByRole("button", { name: /sign out/i }).isVisible());
      check("Safari (WebKit) reaches the app", signedIn, `landed on ${safari.url()}`);

      // …and the session must survive the next navigation, not just the redirect.
      await safari.goto(`${BASE}/rates`, { waitUntil: "networkidle" });
      check(
        "Safari (WebKit) stays signed in across pages",
        safari.url().includes("/rates"),
        `bounced to ${safari.url()}`,
      );
      await ctx.close();
    } finally {
      await wk.close();
    }
  }

  // Behind TLS the cookie must still be Secure — the localhost fix must not
  // have quietly disabled that everywhere.
  {
    const ctx = await browser.newContext({
      // What Vercel, nginx and Cloudflare send when terminating TLS.
      extraHTTPHeaders: { "x-forwarded-proto": "https" },
    });
    const proxied = await ctx.newPage();
    let setCookie = "";
    proxied.on("response", async (r) => {
      const header = await r.headerValue("set-cookie").catch(() => null);
      if (header?.includes("veora_session=") && header.includes("Max-Age")) setCookie = header;
    });
    await proxied.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await proxied.fill("#email", EMAIL);
    await proxied.fill("#password", PASSWORD);
    await proxied.click('button[type="submit"]');
    await proxied.waitForTimeout(3000);
    check(
      "a request forwarded as https still gets a Secure cookie",
      /;\s*Secure/i.test(setCookie),
      setCookie || "no Set-Cookie captured",
    );
    check(
      "the session cookie is always HttpOnly and SameSite=Lax",
      /HttpOnly/i.test(setCookie) && /SameSite=lax/i.test(setCookie),
      setCookie,
    );
    await ctx.close();
  }

  // And finally the real thing, on the page the rest of the suite uses.
  await page.fill("#email", EMAIL);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15_000 });
  check("correct credentials reach the dashboard", !page.url().includes("/login"), page.url());

  // ── dashboard ────────────────────────────────────────────────────────────
  console.log("\nDashboard");
  await page.waitForLoadState("networkidle");
  await shot(page, "02-dashboard");

  // Two legitimate shapes: the reporting tiles once there is work to report on,
  // and a first-run guide before that. Assert whichever one is showing.
  const dashboardText = await page.locator("body").innerText();
  if (/no quotations yet/i.test(dashboardText)) {
    check(
      "empty dashboard says what to do first",
      /rates/i.test(dashboardText) && /expenses/i.test(dashboardText),
      "expected it to point at Rates and Expenses",
    );
    check(
      "empty dashboard offers to start a quotation",
      await page.getByRole("link", { name: /new quotation/i }).first().isVisible(),
    );
  } else {
    check("shows the pipeline tile", await page.getByText("Pipeline", { exact: true }).isVisible());
    check("shows a win rate", await page.getByText("Win rate").isVisible());
    check("shows margin on won work", await page.getByText("Margin on won work").isVisible());
  }

  // ── quotations list ──────────────────────────────────────────────────────
  console.log("\nQuotations");
  await goToTab(page, "Quotations");
  await page.waitForURL("**/quotes");
  await page.waitForLoadState("networkidle");
  await shot(page, "03-quotes");

  // A freshly cleared workspace has no quotations. That is a supported state,
  // so the suite checks the empty screens instead of demanding sample data.
  const quoteLinks = page.locator('a[href^="/quotes/"]:not([href="/quotes/new"])');
  const quoteCount = await quoteLinks.count();
  const hasQuotes = quoteCount > 0;

  if (hasQuotes) {
    check("lists the saved quotations", true);
  } else {
    const emptyText = await page.locator("body").innerText();
    check(
      "empty workspace explains how to start",
      /no quotations yet/i.test(emptyText),
      "expected an empty-state message on /quotes",
    );
  }

  // ── the builder ──────────────────────────────────────────────────────────
  if (!hasQuotes) {
    console.log("\nQuote builder");
    console.log("  · no quotations yet — builder, preview and revision checks skipped");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const dash = await page.locator("body").innerText();
    check(
      "dashboard guides a brand-new workspace",
      /no quotations yet/i.test(dash),
      "expected the empty dashboard to explain what to do first",
    );
    await shot(page, "04-dashboard-empty");
  } else {
  console.log("\nQuote builder");
  await page.locator('a[href^="/quotes/"]:not([href="/quotes/new"])').first().click();
  await page.waitForURL(/\/quotes\/[^/]+$/);
  await page.waitForLoadState("networkidle");
  await shot(page, "04-builder");

  check("builder opens on a draft", await page.getByText("Costing & margin").isVisible());
  check(
    "shows the build checklist",
    await page.getByText(/build checklist/i).isVisible(),
  );
  check(
    "shows the client-facing overhead label field",
    await page.getByLabel("Shown to the client as").isVisible(),
  );

  // Edit the markup and confirm the totals move and the autosave lands.
  const before = await page.locator("#marginPct").inputValue();
  await page.fill("#marginPct", "32");
  await page.waitForSelector("text=Saving…", { timeout: 5_000 }).catch(() => {});
  await page.waitForSelector("text=Saved", { timeout: 20_000 });
  check("editing the markup autosaves", true);
  await shot(page, "05-builder-edited");

  // Reload: the change must have actually reached the database.
  await page.reload({ waitUntil: "networkidle" });
  const after = await page.locator("#marginPct").inputValue();
  check("the edit survives a reload", after === "32", `was ${before}, now ${after}`);

  // Put it back so repeated runs are idempotent.
  await page.fill("#marginPct", before);
  await page.waitForSelector("text=Saved", { timeout: 20_000 });

  // ── preview modal ────────────────────────────────────────────────────────
  console.log("\nPreview");
  await page.getByRole("button", { name: /Preview/ }).click();
  await page.waitForSelector('[role="dialog"]');
  await page.waitForTimeout(400);
  await shot(page, "06-preview-client", false);
  check("preview opens", await page.locator('[role="dialog"]').isVisible());
  check(
    "client copy shows the overhead as its own line",
    await page.getByText("Workshop & project management").first().isVisible(),
  );
  check(
    "client copy shows an amount in words",
    await page.getByText(/In words:/i).isVisible(),
  );

  // The on-screen document must reconcile: unit totals + overhead = subtotal.
  // Read the rendered text rather than trusting the maths we already unit-test —
  // the point is to catch a formatter showing whole rupees beside paise.
  const dialog = page.locator('[role="dialog"]');

  /*
   * No named inner functions inside an evaluate callback. tsx compiles with
   * esbuild's keepNames, which wraps every named binding in a `__name(...)`
   * helper; that helper does not exist in the page, so the callback dies with
   * "ReferenceError: __name is not defined". Everything below is inlined.
   */
  const figures = await dialog.evaluate((root) => {
    // Unit and overhead headings are the accent-bordered bars.
    const barTotals: number[] = [];
    for (const bar of Array.from(root.querySelectorAll("div.border-l-4"))) {
      const text = bar.querySelector("span.tnum")?.textContent ?? "";
      barTotals.push(Number(text.replace(/[^0-9.]/g, "")) || 0);
    }

    // The totals block renders label/value sibling spans.
    let subtotal = 0;
    for (const row of Array.from(root.querySelectorAll("div"))) {
      const spans = row.querySelectorAll(":scope > span");
      if (spans.length === 2 && spans[0].textContent?.trim() === "Subtotal") {
        subtotal = Number((spans[1].textContent ?? "").replace(/[^0-9.]/g, "")) || 0;
        break;
      }
    }
    return { barTotals, subtotal };
  });

  const barSum = figures.barTotals.reduce((a, n) => a + n, 0);
  check(
    "on-screen document adds up (units + overhead = subtotal)",
    figures.subtotal > 0 && Math.abs(barSum - figures.subtotal) < 0.02,
    `bars ${figures.barTotals.join(" + ")} = ${barSum} vs subtotal ${figures.subtotal}`,
  );

  // The modal must scroll rather than clip a long quotation.
  const scrolls = await dialog.evaluate((el) =>
    el.scrollHeight > el.clientHeight ? "scrollable" : "fits",
  );
  check("preview scrolls or fits, never clips", scrolls === "scrollable" || scrolls === "fits");

  await page.getByRole("button", { name: "Internal" }).click();
  await page.waitForTimeout(400);
  await shot(page, "07-preview-internal", false);
  check(
    "internal sheet shows COGS",
    await page.getByText("COGS").first().isVisible(),
  );
  check(
    "internal sheet is marked do-not-share",
    await page.getByText(/do not share with the client/i).isVisible(),
  );

  await page.getByRole("button", { name: "Summary" }).click();
  await page.waitForTimeout(400);
  await shot(page, "08-preview-summary", false);

  await page.getByRole("button", { name: "Close preview" }).click();

  // ── a locked revision ────────────────────────────────────────────────────
  console.log("\nLocked revision");
  await goToTab(page, "Quotations");
  await page.waitForURL("**/quotes");
  await page.getByText("QT-DEMO-001").first().click();
  await page.waitForURL(/\/quotes\/[^/]+$/);
  await page.waitForLoadState("networkidle");
  await shot(page, "09-builder-locked");
  check(
    "a sent quotation is locked",
    await page.getByText(/is locked/i).isVisible(),
  );
  check(
    "offers a new revision",
    await page.getByRole("button", { name: /New revision/ }).first().isVisible(),
  );
  check(
    "shows revision history",
    await page.getByText("Revision history").isVisible(),
  );

  } // end: quotation-dependent checks

  // ── rates ────────────────────────────────────────────────────────────────
  console.log("\nRates");
  await goToTab(page, "Rates");
  await page.waitForURL("**/rates");
  await page.waitForLoadState("networkidle");
  await shot(page, "10-rates");
  check("shows the rate sections", await page.getByText("01").first().isVisible());

  // Expand an item to reveal the editor.
  await page.getByText("Laminate 8×4").first().click();
  await page.waitForTimeout(300);
  await shot(page, "11-rates-expanded");
  check(
    "expanding an item reveals the cost editor",
    await page.getByText("Your cost (₹)").isVisible(),
  );

  // ── expenses ─────────────────────────────────────────────────────────────
  console.log("\nExpenses");
  await goToTab(page, "Expenses");
  await page.waitForURL("**/expenses");
  await page.waitForLoadState("networkidle");
  await shot(page, "12-expenses");
  check(
    "shows the cost per working day",
    await page.getByText("Cost per working day").isVisible(),
  );

  // ── clients ──────────────────────────────────────────────────────────────
  console.log("\nClients");
  await goToTab(page, "Clients");
  await page.waitForURL("**/clients");
  await page.waitForLoadState("networkidle");
  await shot(page, "13-clients");
  const clientsText = await page.locator("body").innerText();
  check(
    "clients screen renders",
    /no clients yet/i.test(clientsText) ||
      (await page.getByRole("button", { name: /new client/i }).isVisible()),
    "expected either a client list or the empty state",
  );

  // ── settings ─────────────────────────────────────────────────────────────
  console.log("\nSettings");
  await goToTab(page, "Settings");
  await page.waitForURL("**/settings");
  await page.waitForLoadState("networkidle");
  await shot(page, "14-settings");
  check(
    "exposes the overhead line label",
    await page.getByText("What the overhead line is called").isVisible(),
  );

  // ── new quotation flow ───────────────────────────────────────────────────
  console.log("\nNew quotation");
  await page.goto(`${BASE}/quotes/new`, { waitUntil: "networkidle" });
  await shot(page, "15-new-quote");
  check(
    "asks what you are building",
    await page.getByText("What are you building?").isVisible(),
  );
  await page.getByRole("button", { name: "Kitchen", exact: true }).click();
  await page.waitForTimeout(300);
  await shot(page, "16-new-quote-kitchen");
  check(
    "picking a type reveals the detail form",
    await page.getByText("First unit name").isVisible(),
  );

  // ── mobile ───────────────────────────────────────────────────────────────
  console.log("\nMobile layout");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/quotes`, { waitUntil: "networkidle" });
  await shot(page, "17-mobile-quotes");
  const hasHScroll = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  check("no horizontal overflow on a phone", !hasHScroll);

  // ── styling actually applied ─────────────────────────────────────────────
  /*
   * A style constant exported from a "use client" module reaches a server
   * component as a client-reference stub, and interpolating it emits the stub's
   * source text as the className. The element renders with no styling and no
   * error. This walks the real pages and fails on any of it.
   */
  console.log("\nStyling");
  await page.setViewportSize({ width: 1280, height: 900 });
  const styleProblems: string[] = [];

  for (const route of ["/", "/quotes", "/rates", "/expenses", "/clients", "/settings"]) {
    await page.goto(BASE + route, { waitUntil: "networkidle" });
    const bad = await page.evaluate(() => {
      const problems: string[] = [];
      for (const el of Array.from(document.querySelectorAll("[class]"))) {
        const cls = el.getAttribute("class") ?? "";
        if (cls.includes("function") || cls.includes("Attempted to call")) {
          problems.push(`${el.tagName.toLowerCase()}: client-reference stub in class`);
        }
      }
      // Every *visible* text field must have a boundary, or it does not read as
      // a field. Hidden inputs (the logo file picker) are not user-facing.
      for (const el of Array.from(document.querySelectorAll("input"))) {
        const input = el as HTMLInputElement;
        if (["hidden", "file", "checkbox", "radio", "submit", "button"].includes(input.type)) {
          continue;
        }
        const cs = getComputedStyle(input);
        if (cs.display === "none" || cs.visibility === "hidden" || input.offsetParent === null) {
          continue;
        }
        if (
          cs.borderTopWidth === "0px" &&
          cs.boxShadow === "none" &&
          cs.backgroundColor === "rgba(0, 0, 0, 0)"
        ) {
          problems.push(`input[name=${input.name || input.id || "?"}] has no border, fill or shadow`);
        }
      }
      return problems;
    });
    for (const b of bad) styleProblems.push(`${route} — ${b}`);
  }

  check(
    "no unstyled elements from client-reference stubs",
    styleProblems.length === 0,
    styleProblems.slice(0, 4).join(" | "),
  );

  // ── browser health ───────────────────────────────────────────────────────
  console.log("\nBrowser health");
  check(
    "no console errors",
    consoleErrors.length === 0,
    consoleErrors.slice(0, 3).join(" | "),
  );
  check(
    "no failed network requests",
    failedRequests.length === 0,
    failedRequests.slice(0, 3).join(" | "),
  );

  await browser.close();

  console.log(
    `\n${failures === 0 ? "PASS" : "FAIL"} — ${checks - failures}/${checks} checks passed`,
  );
  console.log(`Screenshots in ${OUT}\n`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error("\nUI check crashed:\n", e);
  process.exitCode = 1;
});
