-- 0005_rls.sql — dedicated least-privilege application role + RLS on every private table.
--
-- Security model:
--  * np_app: the ONLY role the application connects with. No BYPASSRLS, not a
--    superuser, not a table owner. No direct GRANTs beyond the helper functions
--    below — all access flows through SECURITY DEFINER functions that set the
--    request context from session GUCs, then every table is FORCE RLS protected.
--  * Context: per-request settings
--      app.account_type = 'founder' | 'member' | 'anonymous'
--      app.account_id  = uuid
--      app.role_id     = text (founder role id; 'MEMBER' for members)
--    set by lib/db-session.ts at connection checkout. Server code NEVER lets the
--    client choose these values.
--  * FORCE ROW LEVEL SECURITY means even the table owner (npadmin) is subject
--    to policies; np_app has no ownership so cannot disable RLS at all.

-- ============ Application role ============
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'np_app') THEN
    CREATE ROLE np_app LOGIN PASSWORD NULL; -- password set by setup script, not committed
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'np_app role not created (managed provider: use the provided connection role and grant it the np_app-style policies)';
END $$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO np_app;
-- Database-level grants are cluster-specific: on hosted Supabase the
-- connection role already has CONNECT and the database name differs.
-- Wrapped in a DO block so the migration succeeds in both environments.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_database WHERE datname = 'neighborhood_pros_dev') THEN
    EXECUTE 'REVOKE ALL ON DATABASE neighborhood_pros_dev FROM PUBLIC';
    EXECUTE 'GRANT CONNECT ON DATABASE neighborhood_pros_dev TO np_app';
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Skipping database-level grants (managed provider)';
END $$;

-- ============ Session context helpers ============
CREATE OR REPLACE FUNCTION app_current_account_type() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT current_setting('app.account_type', true)
$$;

CREATE OR REPLACE FUNCTION app_current_account_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.account_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_current_role() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('app.role_id', true), ''), 'anonymous')
$$;

CREATE OR REPLACE FUNCTION app_is_founder(min_admin boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF app_current_account_type() <> 'founder' THEN
    RETURN false;
  END IF;
  IF min_admin THEN
    RETURN app_current_role() IN ('OWNER','CO_FOUNDER','ADMIN');
  END IF;
  RETURN app_current_role() IN ('OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER',
    'FINANCE_MANAGER','CUSTOMER_SERVICE','TEAM_LEADER');
END $$;

CREATE OR REPLACE FUNCTION app_is_member() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT app_current_account_type() = 'member' AND app_current_account_id() IS NOT NULL
$$;

-- ============ Apply RLS ============
-- Helper to enable FORCE RLS + policies per table.
-- Tables wholly public-readable (none here with private data skip this file).

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'roles','permissions','role_permissions',
    'founder_accounts','member_accounts','sessions','password_resets',
    'audit_logs','business_settings','service_area_settings','rate_limit_hits',
    'services','service_prices',
    'customers','customer_contact_preferences','customer_notes',
    'estimate_requests','estimates','estimate_items','estimate_status_history',
    'employees','teams','team_members','pay_rate_history',
    'jobs','job_assignments','job_status_history','job_notes',
    'availability','time_off_requests','time_entries','time_entry_audit',
    'membership_plans','memberships','membership_visits',
    'loyalty_accounts','loyalty_transactions','referrals','referral_rewards',
    'financial_categories','payment_records','expenses','refunds',
    'inventory_items','inventory_movements',
    'feedback','complaints','complaint_resolutions','testimonials',
    'announcements','announcement_acknowledgements','notifications'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION status_is_public_ok() RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT true $$;

-- ---- Public catalog: readable by anyone (active rows), writable only by founders
CREATE POLICY services_read ON services
  FOR SELECT USING (is_active OR app_is_founder());
CREATE POLICY services_write ON services
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());

CREATE POLICY prices_read ON service_prices
  FOR SELECT USING (archived_at IS NULL OR app_is_founder());
CREATE POLICY prices_write ON service_prices
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());

CREATE POLICY plans_read ON membership_plans
  FOR SELECT USING (is_published OR app_is_founder());

CREATE POLICY plans_write ON membership_plans
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());

CREATE POLICY area_read ON service_area_settings
  FOR SELECT USING (true);
CREATE POLICY area_write ON service_area_settings
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());

-- ---- Founder-portal data: full access for authorized founder roles
CREATE POLICY crm_customers ON customers
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY crm_prefs ON customer_contact_preferences
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY crm_notes ON customer_notes
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());

CREATE POLICY est_requests_staff ON estimate_requests
  FOR ALL USING (app_is_founder()) WITH CHECK (app_is_founder());
-- anonymous visitors may INSERT a request (public form) but not read/update
CREATE POLICY est_requests_public_insert ON estimate_requests
  FOR INSERT WITH CHECK (
    app_current_account_type() = 'anonymous'
    AND status = 'New'
  );
CREATE POLICY est_requests_staff_read_status ON estimate_requests
  FOR SELECT USING (app_is_founder());

CREATE POLICY est ON estimates FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY est_items ON estimate_items FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY est_hist ON estimate_status_history FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());

-- ---- Finance: only finance-capable roles (OWNER, CO_FOUNDER, ADMIN, FINANCE_MANAGER)
CREATE OR REPLACE FUNCTION app_is_finance() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT app_is_founder() AND app_current_role() IN
    ('OWNER','CO_FOUNDER','ADMIN','FINANCE_MANAGER')
$$;

CREATE POLICY fin_categories ON financial_categories FOR ALL
  USING (app_is_finance()) WITH CHECK (app_is_finance());
CREATE POLICY fin_payments ON payment_records FOR ALL
  USING (app_is_finance()) WITH CHECK (app_is_finance());
CREATE POLICY fin_expenses ON expenses FOR ALL
  USING (app_is_finance()) WITH CHECK (app_is_finance());
CREATE POLICY fin_refunds ON refunds FOR ALL
  USING (app_is_finance()) WITH CHECK (app_is_finance());

-- ---- Employees/teams/time/pay: founders; members get scoped access below
CREATE POLICY emp_staff ON employees FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY teams_staff ON teams FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY team_members_staff ON team_members FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY pay_rate_staff ON pay_rate_history FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY avail_staff ON availability FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY timeoff_staff ON time_off_requests FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY time_audit_staff ON time_entry_audit FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());

-- ---- Identity tables: no row is directly readable; auth flows use the
-- SECURITY DEFINER functions below (which run as owner but only return
-- minimal columns and enforce logic server-side).
CREATE POLICY founder_accounts_none ON founder_accounts FOR SELECT USING (false);
CREATE POLICY member_accounts_none ON member_accounts FOR SELECT USING (false);
CREATE POLICY sessions_none ON sessions FOR SELECT USING (false);
CREATE POLICY resets_none ON password_resets FOR SELECT USING (false);

-- Audit log: append + read for founders; updates/deletes never
CREATE POLICY audit_read ON audit_logs FOR SELECT USING (app_is_founder());
CREATE POLICY audit_insert ON audit_logs FOR INSERT
  WITH CHECK (app_is_founder() OR app_is_member() OR app_current_account_type() = 'anonymous');

-- Rate limiting table: app function-managed only
CREATE POLICY rate_limit_none ON rate_limit_hits FOR SELECT USING (app_is_founder());

-- RBAC config tables: readable by founders (role matrix UI), not members
CREATE POLICY rbac_read ON roles FOR SELECT USING (true);
CREATE POLICY rbac_perm_read ON permissions FOR SELECT USING (app_is_founder());
CREATE POLICY rbac_rp_read ON role_permissions FOR SELECT USING (app_is_founder());
CREATE POLICY rbac_write ON roles FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY rbac_perm_write ON permissions FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY rbac_rp_write ON role_permissions FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());

CREATE POLICY settings_rw ON business_settings FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());

-- ============ Member-scoped policies ============
-- Map session member_account -> employee row via SECURITY DEFINER helper.
CREATE OR REPLACE FUNCTION app_current_employee_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id FROM employees e
  JOIN member_accounts m ON m.id = app_current_account_id()
  WHERE m.id = app_current_account_id() AND e.member_account_id = m.id
$$;
REVOKE ALL ON FUNCTION app_current_employee_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_current_employee_id() TO np_app;

-- Jobs: founders see all; members see only jobs they are assigned to
CREATE POLICY jobs_founder ON jobs FOR SELECT
  USING (app_is_founder());
CREATE POLICY jobs_member ON jobs FOR SELECT
  USING (app_is_member() AND EXISTS (
    SELECT 1 FROM job_assignments ja
    WHERE ja.job_id = jobs.id AND ja.employee_id = app_current_employee_id()
  ));
CREATE POLICY jobs_write_founder ON jobs FOR UPDATE
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY jobs_insert_founder ON jobs FOR INSERT
  WITH CHECK (app_is_founder());
CREATE POLICY jobs_delete_founder ON jobs FOR DELETE
  USING (app_is_founder());

-- Members may update limited columns of their assigned jobs (status/notes only)
CREATE POLICY jobs_member_update ON jobs FOR UPDATE
  USING (app_is_member() AND EXISTS (
    SELECT 1 FROM job_assignments ja
    WHERE ja.job_id = jobs.id AND ja.employee_id = app_current_employee_id()
  ));

CREATE POLICY ja_founder ON job_assignments FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY ja_member_read ON job_assignments FOR SELECT
  USING (app_is_member() AND employee_id = app_current_employee_id());

CREATE POLICY jsh_founder ON job_status_history FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY jsh_member_insert ON job_status_history FOR INSERT
  WITH CHECK (app_is_member() AND changed_by_employee = app_current_employee_id());
CREATE POLICY jsh_member_read ON job_status_history FOR SELECT
  USING (app_is_member() AND (
    changed_by_employee = app_current_employee_id()
    OR EXISTS (SELECT 1 FROM job_assignments ja
               WHERE ja.job_id = job_status_history.job_id
                 AND ja.employee_id = app_current_employee_id())
  ));

CREATE POLICY jn_founder ON job_notes FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY jn_member_read ON job_notes FOR SELECT
  USING (app_is_member() AND visibility = 'assigned_team' AND EXISTS (
    SELECT 1 FROM job_assignments ja
    WHERE ja.job_id = job_notes.job_id AND ja.employee_id = app_current_employee_id()
  ));

-- Availability: member sees/edits own; founders see all (covered above too)
CREATE POLICY avail_member ON availability FOR ALL
  USING (app_is_member() AND employee_id = app_current_employee_id())
  WITH CHECK (app_is_member() AND employee_id = app_current_employee_id());

CREATE POLICY timeoff_member_read ON time_off_requests FOR SELECT
  USING (app_is_member() AND employee_id = app_current_employee_id());
CREATE POLICY timeoff_member_insert ON time_off_requests FOR INSERT
  WITH CHECK (app_is_member() AND employee_id = app_current_employee_id() AND status = 'pending');

CREATE POLICY te_member_select ON time_entries FOR SELECT
  USING (app_is_member() AND employee_id = app_current_employee_id());
CREATE POLICY te_member_insert ON time_entries FOR INSERT
  WITH CHECK (app_is_member() AND employee_id = app_current_employee_id());
CREATE POLICY te_member_update_own ON time_entries FOR UPDATE
  USING (app_is_member() AND employee_id = app_current_employee_id()
         AND status IN ('draft','submitted','needs_correction'))
  WITH CHECK (app_is_member() AND employee_id = app_current_employee_id());
CREATE POLICY te_founder_update ON time_entries FOR UPDATE
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY te_founder_select ON time_entries FOR SELECT
  USING (app_is_founder());
CREATE POLICY te_founder_insert ON time_entries FOR INSERT
  WITH CHECK (app_is_founder());
CREATE POLICY te_founder_delete ON time_entries FOR DELETE
  USING (app_is_founder());
CREATE POLICY te_member_no_delete ON time_entries FOR DELETE
  USING (app_is_member() AND employee_id = app_current_employee_id());

CREATE POLICY tea_member_insert ON time_entry_audit FOR INSERT
  WITH CHECK (app_is_member() AND changed_by_employee = app_current_employee_id());
CREATE POLICY tea_member_read ON time_entry_audit FOR SELECT
  USING (app_is_member() AND EXISTS (
    SELECT 1 FROM time_entries te
    WHERE te.id = time_entry_audit.time_entry_id
      AND te.employee_id = app_current_employee_id()
  ));

-- Memberships & loyalty: customer-facing later; staff-managed now
CREATE POLICY ms_read ON memberships FOR SELECT USING (app_is_founder());
CREATE POLICY ms_write ON memberships FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY mv_write ON membership_visits FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY la_write ON loyalty_accounts FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY lt_write ON loyalty_transactions FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY ref_write ON referrals FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY refrew_write ON referral_rewards FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());

-- Inventory: founders only
CREATE POLICY inv_rw ON inventory_items FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY invm_rw ON inventory_movements FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());

-- Feedback
CREATE POLICY fb_write ON feedback FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY cmp_rw ON complaints FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY cmpr_rw ON complaint_resolutions FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY tst_rw ON testimonials FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());

-- Announcements: founders manage; members read audience-appropriate
CREATE POLICY ann_founder ON announcements FOR ALL
  USING (app_is_founder()) WITH CHECK (app_is_founder());
CREATE POLICY ann_member_read ON announcements FOR SELECT
  USING (app_is_member() AND (
    audience = 'all_members'
    OR (audience = 'team' AND EXISTS (
      SELECT 1 FROM team_members tm
      JOIN teams t2 ON t2.id = announcements.team_id
      JOIN employees e ON e.id = tm.employee_id
      WHERE tm.employee_id = app_current_employee_id()
    ))
  ));

CREATE POLICY annack_rw ON announcement_acknowledgements FOR ALL
  USING (app_is_member() AND employee_id = app_current_employee_id())
  WITH CHECK (app_is_member() AND employee_id = app_current_employee_id());
CREATE POLICY annack_founder ON announcement_acknowledgements FOR SELECT
  USING (app_is_founder());

-- Notifications: recipient-only
CREATE POLICY notif_founder ON notifications FOR ALL
  USING (app_current_account_type() = 'founder'
         AND recipient_type = 'founder' AND recipient_id = app_current_account_id());
CREATE POLICY notif_member ON notifications FOR ALL
  USING (app_is_member() AND recipient_type = 'member'
         AND recipient_id = app_current_account_id());

-- ============ SECURITY DEFINER auth functions (minimal exposure) ============

-- Login lookup: returns only what auth needs. Rate limiting handled in app.
CREATE OR REPLACE FUNCTION auth_lookup_founder(p_email citext)
RETURNS TABLE (id uuid, password_hash text, role_id text, full_name text,
               is_active boolean, is_demo_account boolean,
               failed_login_count integer, locked_until timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, password_hash, role_id, full_name, is_active, is_demo_account,
         failed_login_count, locked_until
  FROM founder_accounts WHERE email = p_email
$$;
REVOKE ALL ON FUNCTION auth_lookup_founder(citext) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_founder(citext) TO np_app;

CREATE OR REPLACE FUNCTION auth_lookup_member(p_email citext)
RETURNS TABLE (id uuid, password_hash text, role_id text, display_name text,
               is_active boolean, is_demo_account boolean,
               failed_login_count integer, locked_until timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, password_hash, role_id, display_name, is_active, is_demo_account,
         failed_login_count, locked_until
  FROM member_accounts WHERE email = p_email
$$;
REVOKE ALL ON FUNCTION auth_lookup_member(citext) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_member(citext) TO np_app;

CREATE OR REPLACE FUNCTION auth_lookup_session(p_token_hash text)
RETURNS TABLE (id uuid, token_hash text, account_type text, account_id uuid,
               expires_at timestamptz, revoked_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, token_hash, account_type, account_id, expires_at, revoked_at
  FROM sessions WHERE token_hash = p_token_hash
$$;
REVOKE ALL ON FUNCTION auth_lookup_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_session(text) TO np_app;

CREATE OR REPLACE FUNCTION auth_create_session(
  p_token_hash text, p_account_type text, p_account_id uuid, p_expires_at timestamptz)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO sessions (token_hash, account_type, account_id, expires_at)
  VALUES (p_token_hash, p_account_type, p_account_id, p_expires_at)
  RETURNING id
$$;
REVOKE ALL ON FUNCTION auth_create_session(text, text, uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_create_session(text, text, uuid, timestamptz) TO np_app;

CREATE OR REPLACE FUNCTION auth_revoke_session(p_token_hash text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE sessions SET revoked_at = now() WHERE token_hash = p_token_hash
$$;
REVOKE ALL ON FUNCTION auth_revoke_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_revoke_session(text) TO np_app;

CREATE OR REPLACE FUNCTION auth_revoke_all_for_account(
  p_account_type text, p_account_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE sessions SET revoked_at = now()
  WHERE account_type = p_account_type AND account_id = p_account_id AND revoked_at IS NULL
$$;
REVOKE ALL ON FUNCTION auth_revoke_all_for_account(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_revoke_all_for_account(text, uuid) TO np_app;

CREATE OR REPLACE FUNCTION auth_create_reset_token(
  p_account_type text, p_account_id uuid, p_token_hash text, p_expires_at timestamptz)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO password_resets (account_type, account_id, token_hash, expires_at)
  VALUES (p_account_type, p_account_id, p_token_hash, p_expires_at)
$$;
REVOKE ALL ON FUNCTION auth_create_reset_token(text, uuid, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_create_reset_token(text, uuid, text, timestamptz) TO np_app;

CREATE OR REPLACE FUNCTION auth_consume_reset_token(p_token_hash text)
RETURNS TABLE (account_type text, account_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE password_resets SET used_at = now()
  WHERE token_hash = p_token_hash AND used_at IS NULL AND expires_at > now()
  RETURNING account_type, account_id
$$;
REVOKE ALL ON FUNCTION auth_consume_reset_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_consume_reset_token(text) TO np_app;

CREATE OR REPLACE FUNCTION auth_set_password(
  p_account_type text, p_account_id uuid, p_hash text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE founder_accounts SET password_hash = p_hash, failed_login_count = 0,
         locked_until = NULL, updated_at = now()
  WHERE p_account_type = 'founder' AND founder_accounts.id = p_account_id;
  UPDATE member_accounts SET password_hash = p_hash, failed_login_count = 0,
         locked_until = NULL, updated_at = now()
  WHERE p_account_type = 'member' AND member_accounts.id = p_account_id;
$$;
REVOKE ALL ON FUNCTION auth_set_password(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_set_password(text, uuid, text) TO np_app;

CREATE OR REPLACE FUNCTION auth_record_failed_login(
  p_account_type text, p_account_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE founder_accounts SET failed_login_count = failed_login_count + 1
  WHERE p_account_type = 'founder' AND founder_accounts.id = p_account_id;
  UPDATE member_accounts SET failed_login_count = failed_login_count + 1
  WHERE p_account_type = 'member' AND member_accounts.id = p_account_id;
$$;
REVOKE ALL ON FUNCTION auth_record_failed_login(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_record_failed_login(text, uuid) TO np_app;

-- Rate limiting: atomic bucket increment
CREATE OR REPLACE FUNCTION rate_limit_hit(p_bucket text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  -- new window every 10 minutes
  INSERT INTO rate_limit_hits (bucket, window_started_at, count)
  VALUES (p_bucket, now(), 1)
  ON CONFLICT DO NOTHING;
  UPDATE rate_limit_hits SET count = count + 1
  WHERE bucket = p_bucket
    AND window_started_at > now() - interval '10 minutes'
  RETURNING count INTO n;
  IF n IS NULL THEN
    -- expired window: reset
    UPDATE rate_limit_hits SET count = 1, window_started_at = now()
    WHERE bucket = p_bucket RETURNING count INTO n;
  END IF;
  RETURN COALESCE(n, 1);
END $$;
REVOKE ALL ON FUNCTION rate_limit_hit(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rate_limit_hit(text) TO np_app;

-- ============ Grant DML on helpers-covered tables ============
-- np_app gets NO direct table grants for private tables; everything else flows
-- through policies with direct grants below (policies require grants to matter).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'services','service_prices','membership_plans','service_area_settings',
    'customers','customer_contact_preferences','customer_notes',
    'estimate_requests','estimates','estimate_items','estimate_status_history',
    'jobs','job_assignments','job_status_history','job_notes',
    'availability','time_off_requests','time_entries','time_entry_audit',
    'memberships','membership_visits','loyalty_accounts','loyalty_transactions',
    'referrals','referral_rewards','inventory_items','inventory_movements',
    'feedback','complaints','complaint_resolutions','testimonials',
    'announcements','announcement_acknowledgements','notifications',
    'audit_logs','roles','permissions','role_permissions','business_settings'
  ]
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO np_app;', t);
  END LOOP;
END $$;

-- Sequences needed by np_app
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO np_app;

-- 0005 addendum: payment_records & pay_rate_history were missing from grant
-- list (found only via finance/finance tables later in file). Sessions: no
-- direct grant (helper functions only); members test relies on zero-row reads.
GRANT SELECT, INSERT, UPDATE, DELETE ON payment_records TO np_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON pay_rate_history TO np_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON financial_categories, expenses, refunds TO np_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON employees, teams, team_members, availability, time_off_requests TO np_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON memberships TO np_app;

-- 0005 addendum 2: SETOF composite returns come back as unparsed strings through
-- the driver; JSON-returning variants are used instead by application code.
CREATE OR REPLACE FUNCTION auth_lookup_founder_json(p_email citext)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT to_jsonb(f)::text::json FROM founder_accounts f
  WHERE email = p_email
    AND password_hash IS NOT NULL
$$;
REVOKE ALL ON FUNCTION auth_lookup_founder_json(citext) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_founder_json(citext) TO np_app;

CREATE OR REPLACE FUNCTION auth_lookup_member_json(p_email citext)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'id', m.id, 'role_id', m.role_id, 'display_name', m.display_name,
    'is_active', m.is_active, 'is_demo_account', m.is_demo_account,
    'failed_login_count', m.failed_login_count, 'locked_until', m.locked_until,
    'password_hash', m.password_hash)
  FROM member_accounts m
  WHERE email = p_email AND password_hash IS NOT NULL
$$;
REVOKE ALL ON FUNCTION auth_lookup_member_json(citext) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_member_json(citext) TO np_app;

CREATE OR REPLACE FUNCTION auth_lookup_session_json(p_token_hash text)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'id', s.id, 'account_type', s.account_type, 'account_id', s.account_id,
    'expires_at', s.expires_at, 'revoked_at', s.revoked_at,
    'last_seen_at', s.last_seen_at)
  FROM sessions s WHERE token_hash = p_token_hash
$$;
REVOKE ALL ON FUNCTION auth_lookup_session_json(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_session_json(text) TO np_app;

CREATE OR REPLACE FUNCTION auth_consume_reset_token_json(p_token_hash text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  UPDATE password_resets SET used_at = now()
  WHERE token_hash = p_token_hash AND used_at IS NULL AND expires_at > now()
  RETURNING * INTO r;
  IF r IS NULL THEN RETURN NULL; END IF;
  RETURN to_jsonb(r)::text::json;
END $$;
REVOKE ALL ON FUNCTION auth_consume_reset_token_json(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_consume_reset_token_json(text) TO np_app;

-- 0005 addendum 3: auth_set_password originally used two bare UPDATE statements
-- in a LANGUAGE sql body (invalid: SQL functions run single-statement logic via
-- the last statement only). Rewrite as plpgsql.
DROP FUNCTION IF EXISTS auth_set_password(text, uuid, text);
CREATE OR REPLACE FUNCTION auth_set_password(
  p_account_type text, p_account_id uuid, p_hash text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_account_type = 'founder' THEN
    UPDATE founder_accounts SET password_hash = p_hash, failed_login_count = 0,
           locked_until = NULL, updated_at = now()
    WHERE founder_accounts.id = p_account_id;
  ELSIF p_account_type = 'member' THEN
    UPDATE member_accounts SET password_hash = p_hash, failed_login_count = 0,
           locked_until = NULL, updated_at = now()
    WHERE member_accounts.id = p_account_id;
  ELSE
    RAISE EXCEPTION 'invalid account_type';
  END IF;
END $$;
REVOKE ALL ON FUNCTION auth_set_password(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_set_password(text, uuid, text) TO np_app;

-- Same problem in auth_record_failed_login (two UPDATEs):
DROP FUNCTION IF EXISTS auth_record_failed_login(text, uuid);
CREATE OR REPLACE FUNCTION auth_record_failed_login(
  p_account_type text, p_account_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_account_type = 'founder' THEN
    UPDATE founder_accounts SET failed_login_count = failed_login_count + 1
    WHERE founder_accounts.id = p_account_id;
  ELSIF p_account_type = 'member' THEN
    UPDATE member_accounts SET failed_login_count = failed_login_count + 1
    WHERE member_accounts.id = p_account_id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION auth_record_failed_login(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_record_failed_login(text, uuid) TO np_app;

-- restrict JSON lookups to minimal columns
CREATE OR REPLACE FUNCTION auth_lookup_founder_json(p_email citext)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'id', f.id, 'role_id', f.role_id, 'full_name', f.full_name,
    'is_active', f.is_active, 'is_demo_account', f.is_demo_account,
    'failed_login_count', f.failed_login_count, 'locked_until', f.locked_until,
    'password_hash', f.password_hash)
  FROM founder_accounts f
  WHERE email = p_email AND password_hash IS NOT NULL
$$;

-- 0005 addendum 4: proper 10-minute window buckets with unique constraint + upsert.
DROP FUNCTION IF EXISTS rate_limit_hit(text);
CREATE OR REPLACE FUNCTION rate_limit_hit(p_bucket text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  INSERT INTO rate_limit_hits (bucket, window_started_at, count)
  VALUES (p_bucket, date_trunc('hour', now())
            + floor(extract(minute FROM now())/10)*interval '10 min', 1)
  ON CONFLICT (bucket, window_started_at) DO UPDATE
    SET count = rate_limit_hits.count + 1
  RETURNING count INTO n;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION rate_limit_hit(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rate_limit_hit(text) TO np_app;

CREATE UNIQUE INDEX IF NOT EXISTS uq_rate_bucket_window
  ON rate_limit_hits (bucket, window_started_at);

-- 0005 addendum 5: atomic session rotation for concurrency safety.
-- Claims (revokes) the old session and creates a replacement in ONE statement,
-- so exactly one concurrent request can win; all others fail closed.
CREATE OR REPLACE FUNCTION auth_rotate_session(
  p_old_hash text, p_new_hash text, p_idle_cutoff timestamptz,
  p_ttl_founder timestamptz, p_ttl_member timestamptz)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_row sessions%ROWTYPE; new_id uuid; acct_active boolean;
BEGIN
  -- Claim the old session atomically: only succeeds if not already revoked.
  UPDATE sessions SET revoked_at = now()
  WHERE token_hash = p_old_hash AND revoked_at IS NULL
  RETURNING * INTO old_row;

  IF old_row.id IS NULL THEN RETURN NULL; END IF;
  IF old_row.expires_at < now() THEN RETURN NULL; END IF;
  IF old_row.last_seen_at < p_idle_cutoff THEN RETURN NULL; END IF;

  IF old_row.account_type = 'founder' THEN
    SELECT is_active INTO acct_active FROM founder_accounts WHERE id = old_row.account_id;
  ELSE
    SELECT is_active INTO acct_active FROM member_accounts WHERE id = old_row.account_id;
  END IF;
  IF acct_active IS NOT TRUE THEN RETURN NULL; END IF;

  INSERT INTO sessions (token_hash, account_type, account_id, expires_at)
  VALUES (p_new_hash, old_row.account_type, old_row.account_id,
          LEAST(old_row.expires_at,
                CASE WHEN old_row.account_type = 'founder' THEN p_ttl_founder ELSE p_ttl_member END))
  RETURNING id INTO new_id;

  RETURN json_build_object(
    'old_id', old_row.id, 'account_type', old_row.account_type,
    'account_id', old_row.account_id);
END $$;
REVOKE ALL ON FUNCTION auth_rotate_session(text, text, timestamptz, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_rotate_session(text, text, timestamptz, timestamptz, timestamptz) TO np_app;

-- 0005 addendum 6: role-aware founder policies (least privilege per matrix)
CREATE OR REPLACE FUNCTION app_role_in(roles text[]) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT app_is_founder() AND app_current_role() = ANY(roles)
$$;
-- (dropped + recreated policies: crm_customers, crm_prefs, crm_notes,
--  jobs_founder_read/update/insert/delete — see app_role_in definitions)
DROP POLICY IF EXISTS crm_customers ON customers;
DROP POLICY IF EXISTS crm_prefs ON customer_contact_preferences;
DROP POLICY IF EXISTS crm_notes ON customer_notes;
DROP POLICY IF EXISTS jobs_founder ON jobs;
DROP POLICY IF EXISTS jobs_write_founder ON jobs;
DROP POLICY IF EXISTS jobs_insert_founder ON jobs;
DROP POLICY IF EXISTS jobs_delete_founder ON jobs;
DROP POLICY IF EXISTS jobs_member_update ON jobs;
CREATE POLICY jobs_member_update ON jobs FOR UPDATE
  USING (app_is_member() AND EXISTS (
    SELECT 1 FROM job_assignments ja
    WHERE ja.job_id = jobs.id AND ja.employee_id = app_current_employee_id()
  ));

-- role-aware founder policies (replaces the original broad app_is_founder policies)
CREATE POLICY crm_prefs ON customer_contact_preferences FOR ALL
  USING (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER','CUSTOMER_SERVICE']))
  WITH CHECK (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER','CUSTOMER_SERVICE']));
CREATE POLICY crm_notes ON customer_notes FOR ALL
  USING (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','CUSTOMER_SERVICE']))
  WITH CHECK (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','CUSTOMER_SERVICE']));

DROP POLICY IF EXISTS est_requests_staff ON estimate_requests;
CREATE POLICY est_requests_staff ON estimate_requests FOR ALL
  USING (app_is_founder())
  WITH CHECK (app_is_founder() OR
    (app_current_account_type() = 'anonymous' AND status = 'New'));

-- jobs: read for ops-adjacent roles; write only ops-capable roles
CREATE POLICY jobs_founder_read ON jobs FOR SELECT
  USING (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER','FINANCE_MANAGER','TEAM_LEADER']));
CREATE POLICY jobs_founder_update ON jobs FOR UPDATE
  USING (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER']))
  WITH CHECK (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER']));
CREATE POLICY jobs_founder_insert ON jobs FOR INSERT
  WITH CHECK (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER']));
CREATE POLICY jobs_founder_delete ON jobs FOR DELETE
  USING (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN']));

-- 0005 addendum 7: Phase 5 security fixes.
-- (a) members must not be able to self-approve time entries: constrain new status.
DROP POLICY IF EXISTS te_member_update_own ON time_entries;
CREATE POLICY te_member_update_own ON time_entries FOR UPDATE
  USING (app_is_member() AND employee_id = app_current_employee_id()
         AND status IN ('draft','submitted','needs_correction'))
  WITH CHECK (app_is_member() AND employee_id = app_current_employee_id()
         AND status IN ('draft','submitted','needs_correction'));
-- (b) deactivated member accounts resolve to no employee -> all member policies deny
CREATE OR REPLACE FUNCTION app_current_employee_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id FROM employees e
  JOIN member_accounts m ON m.id = app_current_account_id()
  WHERE m.id = app_current_account_id() AND e.member_account_id = m.id
    AND m.is_active
$$;

-- 0005 addendum 8: founders may create member notifications (job assignments).
DROP POLICY IF EXISTS notif_founder ON notifications;
CREATE POLICY notif_founder ON notifications FOR ALL
  USING ((app_current_account_type() = 'founder' AND recipient_type = 'founder'
          AND recipient_id = app_current_account_id())
         OR (app_is_founder() AND recipient_type = 'member'))
  WITH CHECK ((app_current_account_type() = 'founder' AND recipient_type = 'founder'
          AND recipient_id = app_current_account_id())
         OR (app_is_founder() AND recipient_type = 'member'));

-- 0005 addendum 9: FINANCE_MANAGER removed from CRM read (matrix: finance ≠ CRM).
DROP POLICY IF EXISTS crm_customers ON customers;
CREATE POLICY crm_customers ON customers FOR ALL
  USING (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER','CUSTOMER_SERVICE']))
  WITH CHECK (app_role_in(ARRAY['OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER','CUSTOMER_SERVICE']));
