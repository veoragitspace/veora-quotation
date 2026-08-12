# Veora Quotation

Costing and quotation software for furniture and interior workshops.

You keep a rate master of what materials and labour actually cost you. You build
a quotation out of units — a kitchen, six vanities, a wardrobe — each priced
line by line. The app allocates a fair share of your monthly fixed costs to the
job, applies your markup, and shows the client a document that never reveals
either. Then it tracks whether you won it.

---

## What it does

**Rate master** — 14 sections, ~80 seeded items covering ply, laminate, shutters,
hardware, handles, lights, installation, transport, CNC and consumables. Per-section
attribute columns (Brand, Thickness, Finish) plus item-only details. Every cost
change is recorded with a timestamp so a margin swing months later is explainable.

**Fixed expenses** — rent, wages, EMIs, power. Divided by working days to give a
daily rate, which each quotation carries according to how long the job occupies
the workshop. This is the number most workshops quote without, and the reason
"profitable" jobs lose money.

**Quotation builder** — multiple units per quotation, each with its own subtotal.
sqft lines compute their quantity from width × height × nos. A per-project-type
build checklist flags what is still missing before the quotation goes out — a
kitchen costed without edge banding is caught here rather than on site.

**Costing** — markup on cost, discount, GST, and a live readout of the margin you
actually keep. Markup and margin are not the same number, so there is a control
that converts a target margin into the markup that achieves it.

Your fixed costs are quoted as their own line — "Workshop & project management",
or whatever you rename it to — rather than smeared across every material rate.
That keeps the rates on the page defensible: a ₹1,250/sqft carcass at 25% markup
quotes at ₹1,562.50, not at some number a client who knows the market will
query.

**Three documents** — client copy (itemised, at scaled rates), client summary
(one line per unit), and an internal costing sheet showing true costs, the full
build-up and your margin, watermarked *do not send*.

**Revisions** — sending a quotation locks it. To change it you create the next
revision, which starts as a copy. What the client saw in Rev A stays exactly as
it was, along with the rates and overhead rate it was priced against.

**Lifecycle and dashboard** — Draft → Sent → Accepted/Rejected, pipeline value,
win rate, margin on won work, revenue by project type, and a follow-up list of
quotations sent over two weeks ago with no reply.

**PDF export** — real server-generated PDFs with your letterhead, page numbers,
repeating table headers, amount in words and a signature block.

---

## Getting started

Requires Node 20.19+, 22.12+ or 24+.

```bash
npm install
cp .env.example .env
```

### 1. A database

Any PostgreSQL 14 or newer. Pick one:

**Local, no Docker, no install** — a real Postgres is downloaded and run for you:

```bash
npm run db:local:fresh     # first time: creates a cluster in .localdb/
npm run db:local           # subsequent runs
```

It prints a `DATABASE_URL`; paste that into `.env`.

**Hosted** — [Neon](https://neon.tech), [Supabase](https://supabase.com) or Vercel
Postgres all have a free tier. Copy the connection string into `DATABASE_URL`. If
it is a *pooled* connection (the host contains `-pooler`), also set
`SHADOW_DATABASE_URL` to the direct one — poolers cannot run migrations.

### 2. A session secret

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Put it in `.env` as `AUTH_SECRET`. Changing this signs everyone out, which is how
you revoke access.

### 3. Migrate, seed, run

```bash
npm run db:migrate     # create the tables
npm run db:seed        # load the starting rate library and expense sheet
npm run dev
```

Open http://localhost:3000. The first visit asks you to create your login.

Optionally, to see the app with data in it:

```bash
npm run db:demo              # 4 realistic quotations across 3 clients
npm run db:demo -- --clear   # remove them again
```

### 4. Starting clean

`npm run db:seed` and `npm run db:demo` leave sample figures behind. When you are
ready to use this for real:

```bash
npm run db:fresh
```

It deletes every quotation and client, restarts quotation numbering at 001,
clears the company details, and sets every catalogue rate and expense to ₹0 —
while keeping your login and the catalogue *structure* (14 sections, 82 item
names, brands and units), which is hours of typing and is not the part that
makes a rate wrong. A ₹0 rate is deliberate: a wrong-but-plausible seeded cost
can reach a client unnoticed, a zero cannot.

### 5. Before you quote for real

Two screens decide whether every number downstream is true:

1. **Rates** — replace the seeded costs with your real purchase costs.
2. **Expenses** — enter your actual monthly fixed costs.

The seeded figures are realistic for an Indian workshop but they are not yours.

---

## Deploying

**Vercel + Neon** is the path of least resistance:

1. Push this repository to GitHub and import it in Vercel.
2. Create a Neon database and copy both connection strings.
3. Set `DATABASE_URL`, `SHADOW_DATABASE_URL` and `AUTH_SECRET` in Vercel's
   environment variables.
4. Deploy. Then run the migration and seed once against production:

```bash
DATABASE_URL="<your production url>" npm run db:migrate
DATABASE_URL="<your production url>" npm run db:seed
```

`npm run build` runs `prisma generate` first, so the client is always built from
the committed schema.

**Backups.** Neon and Supabase both do point-in-time recovery on the free tier —
turn it on. Your rate master is the most valuable thing in here.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run verify` | **Everything**: typecheck, lint, tests, smoke, browser check |
| `npm test` | Unit + integration tests |
| `npm run smoke` | HTTP end-to-end check against a running server |
| `npm run ui:check` | Drives the real UI in a browser and screenshots every screen |
| `npm run db:local` | Start a local Postgres (add `:fresh` the first time) |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Load the starting rate library (never overwrites your edits) |
| `npm run db:demo` | Add or `-- --clear` demo quotations |
| `npm run db:fresh` | Clear all sample data and start with an empty workspace |
| `npm run db:studio` | Prisma Studio — browse the database |
| `npm run reset-password` | Set the login password from the terminal |

---

## How it is put together

```
src/
  lib/            Pure domain logic — no database, no React
    pricing.ts      The totals engine
    money.ts        Rounding, ₹ formatting, amount in words
    project-types.ts  Checklists and section suggestions per job type
    session.ts      Edge-safe JWT signing/verification
  server/
    db.ts           Prisma client (one per process)
    auth.ts         Cookies, password hashing, credential checks
    queries.ts      Every read
    revisions.ts    The revision write path (testable, no "use server")
    dto.ts          Prisma rows → plain serialisable shapes
    actions/        Server actions, one file per area
    pdf/            The PDF document and its vendored fonts
  components/     Client components
  app/            Routes
```

### Three decisions worth knowing about

**Money is Decimal in the database, `number` in the engine.** Prisma's Decimal
cannot cross the server/client boundary, so conversion happens once, in
`dto.ts`. Every monetary result is rounded to paise the moment it is produced.

**The printed document is the source of truth for the price.** Client-facing
rates are the cost rates scaled by `(1 + markup) × (1 − discount)`; the overhead
allocation is quoted separately at the same multiple. Both parts scale by the
same factor, so splitting them changes presentation and never the total.

If the subtotal were the unrounded formula result, the printed lines would not
add up to it — which a client with a calculator finds in a minute. So the
subtotal is the sum of the rounded line amounts, GST is charged on that, whole
rupees are billed with a visible *Round off* line, and the realised margin is
measured against what was actually charged. The document always adds up.

**Fonts are vendored and glyph-checked.** Helvetica has no ₹ (U+20B9), so Noto
Sans ships in the repo. `@react-pdf/renderer` drops characters a font lacks
*silently* — that is how a `-₹0.38` round-off line once rendered as `₹0.38`,
turning a negative into a positive on a document a client signs. Every
character the PDF can emit is now asserted against the real font cmap in
`src/server/pdf/fonts.test.ts`.

**Sent revisions are immutable.** Each one snapshots the daily overhead rate it
was priced against, and every line carries its own copy of the item name,
attributes and rate. Editing your rate master cannot restate a quotation you
already sent.

### Testing

`npm test` runs both suites. The unit tests cover the pricing engine — margin,
discount, GST, overhead allocation, degenerate inputs, and that the document
reconciles. The integration tests run against a real Postgres and cover the
things unit tests cannot: that Decimal columns round-trip without drift, that
derived quantities are recomputed server-side rather than trusted from the
browser, and that stored totals agree with the engine that produced them. They
skip rather than fail when `DATABASE_URL` is unset.

`npm run smoke` drives a running server over HTTP: anonymous redirects,
forged-cookie rejection, every page, and all three PDF variants.

`npm run verify` runs all of it in one command — use this before you deploy.

`npm run ui:check` drives the real UI in Chromium — signs in, visits every
screen, edits a quotation and confirms the autosave survives a reload, opens all
three preview modes, and writes a screenshot of each to `.ui-check/`. Sign-in is checked hardest, since every other
assertion runs behind a session and one screen stands between a user and the
whole app: wrong password, unknown email, malformed email, empty fields, the
peek toggle, pasted whitespace, that a rejected attempt keeps the email so it
need not be retyped, that the cookie stays `Secure` behind TLS — and the whole
flow again in **WebKit**, because the Safari cookie bug above is invisible to a
Chromium-only test run. It also fails on any browser console error and on any
element whose className came out as a client-reference stub. That last check exists because a style constant exported
from a `"use client"` module reaches a server component as a stub rather than a
string: the quotations search box rendered completely unstyled, with no error
anywhere, until a screenshot showed it.

---

## Security notes

- One login for the workshop, held in a signed httpOnly cookie (30 days).
- Passwords are bcrypt at cost 12. An unknown email is compared against a dummy
  hash so it takes the same time as a wrong password.
- Surrounding whitespace is stripped from a password on both set and check.
  Credentials get pasted, pastes carry trailing spaces, and "not recognised" is
  an impossible error to diagnose from the outside. A password therefore cannot
  begin or end with a space.
- The session cookie is marked `Secure` based on whether the request actually
  arrived over HTTPS (`x-forwarded-proto`, else the host), not on NODE_ENV.
  `next start` sets NODE_ENV=production even on http://localhost, and a Secure
  cookie served over plain http is stored by Chrome but **discarded by Safari** —
  which made sign-in bounce back to the login page with no error at all.
- Sign-in errors name the field that is wrong — "no account with that email"
  versus "that password is not correct". A public sign-up site would keep this
  vague to avoid confirming which addresses have accounts; that reasoning does
  not apply to a workspace with exactly one login whose owner knows their own
  address. **If you ever open this to many users, collapse both branches back
  to a single message in `loginAction`.**
- Every password field has a peek toggle, and both auth forms set `noValidate`
  so validation always renders a message in the page rather than relying on a
  browser tooltip that disappears.
- Forgot it? `npm run reset-password`. There is no email server and no second
  account, so this is the recovery path.
- `src/proxy.ts` redirects anonymous requests, and every page and server action
  independently checks the session — the redirect is not the authority.
- Quotations and clients are archived, never hard-deleted, so quotation numbers
  are never silently reused.
