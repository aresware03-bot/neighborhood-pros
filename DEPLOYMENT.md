# DEPLOYMENT.md — Putting Neighborhood Pros on the Internet

This is the exact path from the local project to a live website using **free
tiers** of Supabase (database) and Vercel (hosting). An adult/guardian should
create the accounts. See `PRODUCTION_LAUNCH_CHECKLIST.md` for the full
go-live requirements.

## Overview

```
[Visitors] → [Vercel: Next.js app] → [Supabase: PostgreSQL]
     GitHub repo is the source; Vercel auto-deploys on push
```

## Step 1 — Create the Supabase project (database)

1. Go to https://supabase.com → **Start your project** → sign up.
2. **New project**: any name (e.g. `neighborhood-pros`), a strong database
   password (SAVE IT — shown once), region closest to you.
3. When the project is ready, collect these values:
   - **Connection string (URI)**: Project Settings → Database → Connection
     string → URI. Use the **"Transaction pooler"** URI (port 6543) for the
     app, and the **direct** URI (port 5432) for running migrations.
   - Format: `postgres://postgres.<ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:6543/postgres`

## Step 2 — Put the code on GitHub

From the `neighborhood-pros` folder:

```bash
git remote add origin https://github.com/<your-username>/neighborhood-pros.git
git push -u origin main
```

(Create the empty repo on github.com first — do NOT add a README/license
there, this repo already has them. No secrets are tracked; `.env.local` is
git-ignored.)

## Step 3 — Run the migrations against Supabase (one time)

From the project folder, using the **direct** (port 5432) connection URI:

```bash
DATABASE_URL='postgres://postgres.<ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres' \
DEMO_MODE=true \
  npx tsx scripts/db/migrate.ts
```

Then set the application role password (Supabase gives you `postgres`; give
the app its own role):

```bash
psql 'postgres://postgres.<ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres' \
  -c "ALTER ROLE np_app WITH LOGIN PASSWORD '<choose-a-strong-password>'"
```

(If `np_app` wasn't created by the migration due to managed-provider
restrictions, create it first:
`CREATE ROLE np_app WITH LOGIN PASSWORD '<...>';` — then re-run `migrate.ts`
so the grants/policies attach to it.)

## Step 4 — Deploy to Vercel

1. Go to https://vercel.com → sign up (continue with GitHub is easiest).
2. **Add New → Project** → Import the `neighborhood-pros` repo.
3. Framework preset: **Next.js** (auto-detected). Do not deploy yet — first
   add **Environment Variables** (Production + Preview):

| Name | Value |
|---|---|
| `DATABASE_URL` | direct Supabase URI (5432) — used for auth helpers/migrations |
| `DATABASE_URL_APP` | **pooler URI (6543)** with the `np_app` user + password |
| `SESSION_SECRET` | `openssl rand -hex 32` output |
| `DEMO_MODE` | `false` |
| `MFA_ENCRYPTION_KEY` | another `openssl rand -hex 32` |

4. **Deploy.** You'll get a live URL like
   `https://neighborhood-pros.vercel.app`.

## Step 5 — Verify the live site

- Open the Vercel URL → home page styled, services with prices visible
- `/estimate` → submit a test request → check it appears in Supabase
  (Table Editor → `estimate_requests`)
- `/admin/login` → try `owner@neighborhoodpros.test` → **must be refused**
  (demo blocked in production)
- Admin headers show `X-Frame-Options: DENY` (browser devtools → Network)

## Step 6 — Real accounts (adult-supervised)

1. Sign up on the live site's admin page? **No** — registration is closed by
   design. Create the first founder directly in Supabase:
   - Table Editor → `founder_accounts` → insert row with the real email,
     `role_id = 'OWNER'`, `is_demo_account = false`.
   - Set the password: from a machine with the repo, run a small script or
     use `scripts/db/seed-demo-accounts.ts` as a template (it hashes with
     argon2id).
2. Founder logs in → Team module → invite members (invite flow provisions
   `member_accounts`).
3. Configure Settings → business contact channel, service area, publish
   services/prices.

## Custom domain (optional)

Vercel → Project → Settings → Domains → add your domain → follow the DNS
instructions at your registrar (~$10–15/yr at Namecheap/Cloudflare/etc.).

## Updating the site after launch

```bash
git add -A && git commit -m "changes" && git push
```

Vercel redeploys automatically. Database changes: write a new
`supabase/migrations/NNNN_*.sql` file and run `migrate.ts` against Supabase.

## Troubleshooting

| Problem | Fix |
|---|---|
| 500s on every page | `DATABASE_URL` wrong or migrations not run — check Vercel → Deployments → Runtime Logs |
| Login always says "Invalid email or password" | `DEMO_MODE` not `false`, or the account's `is_active`/`activated_at` not set |
| "Invalid environment configuration" at boot | A required env var missing on Vercel |
| Styles look broken | Hard refresh (Cmd+Shift+R); if persists, check Vercel deployment used the latest commit |
| Estimate requests not appearing | Supabase RLS: anonymous insert policy requires `status='New'` — verify migrations ran fully (`schema_migrations` table lists all 6) |
