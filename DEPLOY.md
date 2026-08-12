# Deploying Veora Quotation

Production runs on **Vercel** (team `veora2`) with **Neon** Postgres, built from
`main` on `github.com/veoragitspace/veora-quotation`.

No secrets in this file. Connection strings and `AUTH_SECRET` live only in
Vercel's environment variables and in your own password manager.

---

## The database

Neon hosts two apps in one project. They are separate **databases**, not
separate schemas:

| Database | Used by | Table naming |
| --- | --- | --- |
| `neondb` | workshop-ledger | quoted CamelCase — `"User"`, `"Project"` |
| `veora`  | **this app** | lowercase snake_case — `users`, `quotes` |

Nothing this app runs will touch `neondb`. Keep it that way: point
`DATABASE_URL` at `/veora`, never `/neondb`.

**Every model here carries `@@map`**, so SQL you type in the Neon console must
use snake_case. `select * from quotes` works; `select * from "Quote"` errors
with `relation "Quote" does not exist`. That is the opposite of workshop-ledger.

### Two connection strings, two jobs

Neon's pooler is PgBouncer in transaction mode. Prisma Migrate takes advisory
locks, which transaction pooling does not carry across statements — so
migrations run on the **direct** connection while the app runs on the
**pooled** one.

```
pooled  ep-<id>-pooler.<region>.aws.neon.tech/veora   → the app (DATABASE_URL)
direct  ep-<id>.<region>.aws.neon.tech/veora          → prisma migrate
```

The direct host is the pooled host with `-pooler` removed. Nothing else differs.

---

## Environment variables

Set on **Production and Preview** both. Preview-only leaves the production
build failing with `Environment variable not found: DATABASE_URL`.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the **pooled** Neon string, ending `/veora` |
| `AUTH_SECRET`  | `openssl rand -hex 32` |

Vercel stores these as **Sensitive**, which is write-only: `vercel env pull`
returns `[SENSITIVE]` and there is no way to read one back, not even as the
account owner. Keep your own copy. To recover a lost one, rotate it at source
(new Neon password) and overwrite.

---

## First deploy, in order

The Vercel build only runs `prisma generate`. **It does not create tables and
does not seed.** Skipping the migration gives you a deployment that goes green
and then 500s on every page.

```bash
# 1. tables — direct connection
DATABASE_URL="<direct>/veora" npx prisma migrate deploy

# 2. the catalogue structure: 14 sections, 82 items
DATABASE_URL="<direct>/veora" npm run db:seed

# 3. clear the sample figures so nothing ships with invented costs
DATABASE_URL="<direct>/veora" npm run db:fresh -- --force

# 4. then push; Vercel builds from main
git push
```

No login is seeded on purpose. The first visit to the live site opens `/setup`,
where you create your own email and password — so no developer-set credential
ever exists in production.

---

## Schema changes later

```bash
npx prisma migrate dev --name what_changed        # locally, writes the migration
DATABASE_URL="<direct>/veora" npx prisma migrate deploy   # apply to Neon
git push                                          # then deploy the code
```

Apply the migration **before** the code that depends on it, or the running
deployment queries columns that do not exist yet.

---

## The commit-author trap

The Vercel plan enforces `COMMIT_AUTHOR_REQUIRED`. A deployment built from a
commit whose **author email** is not `veoraworkspace@gmail.com` is silently
blocked: state `BLOCKED`/`UNKNOWN`, `buildSkipped: true`, and **no build logs**,
so it reads as a build failure when nothing was ever built.

This repo sets the author locally:

```bash
git config user.email veoraworkspace@gmail.com
git config user.name veoragitspace
```

Setting it does not fix commits already made — the email is baked into the
commit object. Amend, or make a fresh correctly-authored commit, and deploy
that. To diagnose: empty logs plus `buildSkipped: true` means seat block, not a
build error.

---

## Verifying a deploy

Test the **production alias** (`veora-quotation.vercel.app`), not the
per-deployment preview URL — those are SSO-locked and look broken to anyone
else.

```bash
vercel inspect <production-url> --scope veora2
curl -sI https://veora-quotation.vercel.app | head -1   # 307 → /login is correct
```

A first request after a quiet period takes a second or two: Neon's free tier
pauses idle databases. That is not a cold-start bug in the app.

---

## Local development

Unrelated to Vercel, and does not need Neon:

```bash
npm run db:local    # a real Postgres, no Docker, data under .localdb/
npm run dev
```

`npm run verify` runs typecheck, lint, tests, an HTTP smoke suite and a browser
suite (Chromium **and** WebKit) against a running server.
