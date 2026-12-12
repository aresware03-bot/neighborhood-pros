# Neighborhood Pros — Platform

**YOUR NEIGHBORHOOD. OUR HELP.**

One Next.js application with three experiences sharing a single PostgreSQL database
(the single source of truth):

1. **Public website** — services, pricing, FAQ, estimate requests (`/`)
2. **Founder/admin portal** — CRM, estimates, jobs, team, finance, inventory,
   memberships/loyalty/referrals, analytics (`/admin`)
3. **Member/employee portal** — assigned jobs, schedule, time tracking, earnings (`/portal`)

## STATUS — living feature tracker

Legend: ✅ complete & tested | 🟡 implemented, not yet fully tested | ⬜ not started

| Area | Status |
|---|---|
| Phase 0: scaffold, Postgres init, migrations runner, smoke tests | ✅ |
| Phase 1: full schema + RLS policies + demo seed | ⬜ |
| Phase 2: auth + RBAC (founder/member) | ⬜ |
| Phase 3: public website | ⬜ |
| Phase 4: founder portal | ⬜ |
| Phase 5: member portal | ⬜ |
| Phase 6: cross-portal integration + security suite | ⬜ |
| Phase 7: polish + delivery | ⬜ |

## Tech stack

- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- PostgreSQL 16 (local dev at `~/np-postgres`; Supabase-compatible migrations in
  `supabase/migrations/` run unchanged on hosted Supabase)
- postgres.js (parameterized queries), Zod validation, Vitest
- Auth: argon2id + DB-backed sessions, HttpOnly cookies (no public sign-up)

## Local setup (macOS)

```bash
# 1. PostgreSQL 16 (one time)
brew install postgresql@16
mkdir -p ~/np-postgres
initdb -D ~/np-postgres -U npadmin --auth-local=trust --auth-host=scram-sha-256

# 2. Start the server (every session)
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
pg_ctl -D ~/np-postgres -l ~/np-postgres/server.log -o "-p 5432" start

# 3. Create the dev database (one time)
psql -U npadmin -d postgres -c "CREATE DATABASE neighborhood_pros_dev OWNER npadmin"
psql -U npadmin -d neighborhood_pros_dev -c "CREATE EXTENSION pgcrypto"

# 4. App config
cp .env.example .env.local
#   - DATABASE_URL password: dev-only, stored in .np-dev-db-secret (never committed)
#   - SESSION_SECRET: openssl rand -hex 32
#   - DEMO_MODE=true

# 5. Migrations
npm install
npx tsx scripts/db/migrate.ts            # apply pending
npx tsx scripts/db/migrate.ts --reset    # DEV ONLY (requires DEMO_MODE=true)

# 6. Run
npm run dev      # http://localhost:3000
npm test         # vitest suite
```

### Environment variables

See `.env.example`. All provider keys (email/SMS/payments) are optional; the app
shows explicit disabled states when they are absent. `DEMO_MODE=true` is required
for the demo OWNER account to exist — it is refused in production mode.

### Recovery procedures

- **Server won't start**: check `~/np-postgres/server.log`; ensure port 5432 is free:
  `lsof -i :5432`.
- **Bad migration**: `npx tsx scripts/db/migrate.ts --reset` re-runs everything from
  scratch (dev only; destroys local demo data).
- **Forgot dev DB password**: regenerate with
  `psql -U npadmin -d postgres -c "ALTER USER npadmin PASSWORD '...'"` over local trust
  auth, update `.env.local`.

## Security notes

- RLS policies on every private table (Phase 1); server-side authorization on every
  action — UI visibility is never the control.
- No card data stored. Payments/email/SMS are integration boundaries with safe
  disabled states.
- Demo accounts are hard-labelled (`is_demo_account`) and disabled unless
  `DEMO_MODE=true`.
- Audit log for sensitive actions.

## Constraints

Built for a high-school-student-run business. Adult/guardian supervision and legal
review (business registration, child-labor/work-permit, tax, insurance, payments,
privacy) are required before real-world use. This software makes no legal-compliance
claims. All seed/demo data is fictional and labelled.
