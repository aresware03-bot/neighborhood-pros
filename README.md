# Neighborhood Pros — Platform

**YOUR NEIGHBORHOOD. OUR HELP.**

One Next.js application with three experiences sharing a single PostgreSQL
database (the single source of truth):

1. **Public website** — services, live pricing, FAQ, estimate requests (`/`)
2. **Founder/admin portal** — dashboard, CRM, estimates, jobs, team, time
   approval, finance, inventory, memberships/loyalty/referrals, feedback,
   announcements, analytics, settings + MFA (`/admin`)
3. **Member/employee portal** — dashboard, My Jobs with status flow, month
   calendar, schedule/availability/time-off, clock in/out + corrections,
   earnings, team, profile (`/portal`)

> **Status**: development-complete, all phases tested (152 automated tests,
> browser E2E). **NOT production-ready** — see
> [PRODUCTION_LAUNCH_CHECKLIST.md](./PRODUCTION_LAUNCH_CHECKLIST.md) for the
> required infrastructure, legal, and adult-supervision steps before launch.

## Architecture

```
src/app/                 → public pages: page.tsx + services|pricing|about|faq|contact|estimate
src/app/admin/(auth)     → founder login, logout, forgot/reset password (no session required)
src/app/admin/(portal)   → 13 founder modules (session + permission guards)
src/app/portal/(auth)    → member login, logout, forgot/reset password
src/app/portal/(app)     → 7 member pages (session guards)
src/lib/db.ts            → admin-connection pool (migrations, auth helpers; npadmin)
src/lib/db-session.ts    → app-role connections with per-request RLS context (np_app)
src/lib/auth/*           → argon2id, rotating sessions, RBAC, TOTP MFA, guards, audit
src/lib/actions/*        → server actions (Zod-validated, permission-gated, audited)
src/middleware.ts        → security headers (X-Frame-Options, nosniff, no-store)
supabase/migrations/     → 0001..0006, Supabase-compatible SQL incl. FORCE RLS
scripts/db/              → migrate.ts runner, seed-demo-accounts.ts
tests/                   → 152 vitest tests (unit, security, E2E workflows)
```

**Three-experience integration**: all state flows through the database. Public
estimate form → `estimate_requests` → founder reviews → estimate → job →
assignment (member notified) → member status updates → founder approval →
payment recording → finance dashboards. No duplicate records, no sync jobs.

## Technology stack

- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- PostgreSQL 16 (local dev at `~/np-postgres`; migrations run unchanged on
  hosted Supabase)
- postgres.js (parameterized; DATE columns returned as strings)
- Zod validation on every mutation
- @node-rs/argon2 (Argon2id), otpauth (TOTP MFA), qrcode
- Vitest (152 tests)

## Security architecture (summary)

- **Least-privilege DB role** `np_app` (no BYPASSRLS/superuser/CREATEROLE);
  **FORCE ROW LEVEL SECURITY** on all 51 private tables; role-aware policies
  per the RBAC matrix; admin connection (`npadmin`) used only for migrations
  and SECURITY DEFINER auth helpers.
- **Auth**: Argon2id (19 MiB, t=2, p=1); DB-backed sessions with SHA-256 token
  hashes, absolute + idle expiry, **atomic rotation** (single-use tokens —
  replay fails closed, no grace window); HttpOnly SameSite cookies, Secure in
  production; lockout after 5 failures (15 min); endpoint rate limits.
- **MFA**: TOTP for founders, secrets AES-256-GCM encrypted at rest,
  self-enrollment only (IDOR-blocked), login accepts `totpCode`.
- **Authorization**: `requirePermission()` (DB role-permission matrix) on every
  server action + page guard + RLS as the final layer. UI visibility is never
  the control.
- **Audit log**: auth, pricing, finance, job, time-approval, and access-denied
  events; never logs secrets.
- **Demo data**: `DEMO_MODE=true` required for demo seed + demo account login;
  every demo row flagged `is_demo_record`/`is_demo_account`.
- Financial integrity: estimates never count as revenue; payments are
  append-only; refunds/audits traceable; no card data stored.

## Local development setup (macOS)

```bash
# 1. PostgreSQL 16 (one time)
brew install postgresql@16
mkdir -p ~/np-postgres
initdb -D ~/np-postgres -U npadmin --auth-local=trust --auth-host=scram-sha-256

# 2. Start the server (every session)
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
pg_ctl -D ~/np-postgres -l ~/np-postgres/server.log -o "-p 5432" start

# 3. Create dev database + roles (one time)
psql -U npadmin -d postgres -c "CREATE DATABASE neighborhood_pros_dev OWNER npadmin"
psql -U npadmin -d neighborhood_pros_dev -c "CREATE EXTENSION pgcrypto"
# np_app role (application role) — set its password:
psql -U npadmin -d neighborhood_pros_dev -c "CREATE ROLE np_app LOGIN PASSWORD 'dev-app-password'"

# 4. App config
cp .env.example .env.local
#   DATABASE_URL       → postgres://npadmin:<dev-db-password>@localhost:5432/neighborhood_pros_dev
#   DATABASE_URL_APP   → postgres://np_app:dev-app-password@localhost:5432/neighborhood_pros_dev
#   SESSION_SECRET     → openssl rand -hex 32
#   DEMO_MODE=true
chmod 600 .env.local

# 5. Install, migrate, seed demo accounts
npm install
npx tsx scripts/db/migrate.ts            # apply all migrations incl. RLS + demo seed
DEMO_OWNER_PASSWORD='dev-demo-owner-2026' \
DEMO_OPS_PASSWORD='dev-demo-ops-2026x' \
DEMO_FINANCE_PASSWORD='dev-demo-fin-2026' \
  npx tsx scripts/db/seed-demo-accounts.ts

# 6. Run
npm run dev                  # http://localhost:3000
npm run build && npm start   # production build
npm test                     # vitest (152 tests; Postgres must be running)
```

**Demo accounts (development only, refuse login when `DEMO_MODE=false`):**
`owner@neighborhoodpros.test` (OWNER), `ops@…` (OPERATIONS_MANAGER),
`finance@…` (FINANCE_MANAGER) — passwords as passed to the seed script above.

## Environment variables

See `.env.example`. Required: `DATABASE_URL`, `DATABASE_URL_APP`,
`SESSION_SECRET`, `DEMO_MODE`. Optional (enable features when set):
`EMAIL_API_KEY` (acknowledgements + reset delivery), `SMS_API_KEY`,
`PAYMENT_PROVIDER_KEY`, `MFA_ENCRYPTION_KEY` (dedicated MFA secret key; falls
back to a derivation of SESSION_SECRET).

## Database migrations & recovery

- Apply: `npx tsx scripts/db/migrate.ts` (tracked in `schema_migrations`)
- Dev reset: `npx tsx scripts/db/migrate.ts --reset` (requires `DEMO_MODE=true`;
  drops all data)
- Rollback: migrations are forward-only; write a new numbered migration to undo
- Server won't start: check `~/np-postgres/server.log`; `lsof -i :5432`
- Forgot DB password: `ALTER USER ... PASSWORD` over the local trust socket
- Corrupted cluster: stop server, back up `~/np-postgres`, re-run `initdb`,
  then `--reset` migrations

## Database roles

| Role | Purpose | Privileges |
|---|---|---|
| `npadmin` | Dev admin/superuser (setup only) | superuser — never the app's role |
| `np_app` | **The application's only role** | no BYPASSRLS/CREATEROLE/CREATEDB; FORCE RLS governed |
| `np_owner_nonsuper` | Test-only owner used to prove FORCE RLS | owns `force_test` (created by tests) |

## Testing

```bash
npm test                 # full suite (Postgres must be running)
npx vitest run tests/security-rls.test.ts    # RLS isolation only
npx vitest run tests/auth.test.ts            # auth/session only
npx vitest run tests/integration-e2e.test.ts # cross-portal workflows
```

## Deployment (when launch checklist is satisfied)

1. Create a hosted Supabase project; run `supabase/migrations/*.sql` via the
   Supabase CLI or SQL editor.
2. Provision the app role per `0005_rls.sql`; never use `service_role` in app
   code paths.
3. Set production env vars (unique `SESSION_SECRET`, dedicated
   `MFA_ENCRYPTION_KEY`, `DEMO_MODE=false`).
4. Deploy to a Node host (Vercel or a container) behind a reverse proxy that
   sanitizes `x-forwarded-for`.
5. Verify cookies are `Secure` (HTTPS), security headers present, and demo
   login is refused.
6. Backups: enable Supabase PITR/daily dumps; test restore quarterly. Recovery
   = restore dump → run `migrate.ts` (idempotent) → verify `schema_migrations`.

## Known limitations

- No email/SMS delivery until providers are configured; reset links must be
  delivered manually by an administrator.
- Payments are manual records only — no payment processing is integrated.
- Member MFA enrollment UI deferred (founder MFA complete; members
  `mfa_required=false` by design).
- Job calendar is member-portal only; founder calendar is list-based.
- This software is built for a minor-run business: adult/guardian supervision
  and legal review are mandatory before real-world use (see checklist). The
  application makes no legal-compliance claims.
