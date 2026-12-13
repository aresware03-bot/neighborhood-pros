# Neighborhood Pros — Production Launch Checklist

**Do not launch until every item marked REQUIRED is complete.**
This document distinguishes completed development work from what remains
before real-world operation. The application is development-complete and
tested; it is **not** production-ready while any REQUIRED item below is open.

## 1. Completed development work ✅

- Public website (7 pages, DB-driven pricing, estimate intake with
  validation/rate-limit/spam protection)
- Founder portal (13 modules, RBAC per approved matrix, audit logging, TOTP MFA)
- Member portal (jobs + status flow, calendar, schedule/time-off, time
  tracking with corrections, earnings view, announcements)
- Security: argon2id, atomic session rotation, FORCE RLS on all private
  tables, least-privilege app role, brute-force lockout, hashed single-use
  reset tokens, demo-account production block
- 152 automated tests + browser E2E verification of critical workflows

## 2. REQUIRED production infrastructure

- [ ] Hosted Supabase (or managed Postgres) project created; all migrations
      applied (`supabase/migrations/*.sql`); migrations idempotency verified
- [ ] Application DB role provisioned per `0005_rls.sql` (no superuser, no
      BYPASSRLS); connection strings stored in the host's secret manager
- [ ] Unique `SESSION_SECRET` (openssl rand -hex 32) and dedicated
      `MFA_ENCRYPTION_KEY` generated for production; `DEMO_MODE=false`
- [ ] HTTPS enforced end-to-end; cookies verified `Secure`
- [ ] Reverse proxy configured to strip/overwrite client `x-forwarded-for`
- [ ] Daily automated DB backups + point-in-time recovery enabled; restore
      rehearsed once and documented
- [ ] Error monitoring (e.g. Sentry) and uptime checks configured
- [ ] Security headers verified in production response (X-Frame-Options,
      nosniff, no-store on admin/portal)

## 3. REQUIRED legal / business approvals (adult supervision mandatory)

This business is run by high-school students. A parent/guardian must verify:

- [ ] Business registration / local licensing requirements
- [ ] Child-labor laws and work-permit requirements for each worker
- [ ] Tax registration and reporting obligations
- [ ] Liability insurance appropriate to the services offered
- [ ] Privacy review (what customer data is collected, retention, deletion)
- [ ] Terms of service / consent language for customers
- [ ] Service-area and scope decisions (no licensed/insured work advertised)

The application deliberately makes no legal-compliance claims and provides
configurable tools only.

## 4. REQUIRED adult-supervised account setup

- [ ] Real founder accounts created (invitation flow); each founder enrolled
      in TOTP and verified at login; `mfa_required=true` confirmed
- [ ] Demo accounts deleted or disabled in the production database
      (`DELETE FROM founder_accounts WHERE is_demo_account;` etc.)
- [ ] All demo records removed (`is_demo_record = true` rows) or clearly
      segregated from real data
- [ ] Member accounts provisioned only for real, guardian-approved workers
- [ ] Pay rates entered with guardian review; earnings understood as
      estimates, not an automated payroll system
- [ ] First real estimate request tested end-to-end and manually confirmed

## 5. Features that remain unavailable (by design)

- **Payment processing** — not integrated; payments recorded manually only.
  Integrate a provider only after item 3 is complete and a guardian opens the
  merchant account.
- **Email/SMS delivery** — no provider configured. Estimate acknowledgements
  and password-reset links require manual handling until configured *and*
  tested with a real delivery.
- **Payroll/tax calculation** — time records and earnings summaries are
  informational; real payroll must be run externally.
- **Member MFA enrollment UI** — founder MFA is complete; member MFA UI is
  deferred.
- **Photo uploads for job evidence** — omitted pending a documented business
  need, consent process, and secure storage.

## 6. Pre-launch verification script

After infrastructure is ready, run through:

1. `npm run build && npm start` on the production host — no errors
2. Submit a test estimate from the public site → appears in founder Estimates
3. Founder login (with TOTP) → dashboard shows the request
4. Convert estimate → job → assign a test member → member sees it in My Jobs
5. Member accepts → completes with note → founder sees status history
6. Record a test payment → Finance totals update → audit log entry exists
7. Attempt demo-owner login → refused
8. Attempt to access `/admin/dashboard` as a member → redirected to login
9. Restore test: restore last backup to a staging DB and run migrations

**When every box above is checked, guardians may approve supervised launch.**
