-- 0001_foundation.sql — RBAC tables, extensions, audit log, business settings.
-- Supabase-compatible: runs on local Postgres 16 and hosted Supabase.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ RBAC ============
CREATE TABLE roles (
  id text PRIMARY KEY, -- OWNER, CO_FOUNDER, ADMIN, OPERATIONS_MANAGER, FINANCE_MANAGER, CUSTOMER_SERVICE, TEAM_LEADER, MEMBER
  description text NOT NULL DEFAULT '',
  is_admin_role boolean NOT NULL DEFAULT false, -- grants founder-portal access
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE permissions (
  id text PRIMARY KEY, -- e.g. 'estimates.read', 'finance.edit', 'jobs.assign'
  description text NOT NULL DEFAULT ''
);

CREATE TABLE role_permissions (
  role_id text NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id text NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

-- Staff/founder accounts (separate from member accounts)
CREATE TABLE founder_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE,
  password_hash text NOT NULL, -- argon2id
  full_name text NOT NULL,
  role_id text NOT NULL REFERENCES roles(id),
  is_demo_account boolean NOT NULL DEFAULT false, -- dev-only labelled accounts
  is_active boolean NOT NULL DEFAULT true,
  invited_by uuid REFERENCES founder_accounts(id),
  activated_at timestamptz,
  deactivated_at timestamptz,
  failed_login_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Member (employee/team) accounts
CREATE TABLE member_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid, -- FK added in team migration (employees)
  email citext NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name text NOT NULL,
  role_id text NOT NULL REFERENCES roles(id), -- MEMBER or TEAM_LEADER
  is_demo_account boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  invited_by uuid REFERENCES founder_accounts(id),
  invitation_token_hash text,
  invitation_expires_at timestamptz,
  activated_at timestamptz,
  deactivated_at timestamptz,
  failed_login_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- DB-backed sessions for both portals (revocable; supports deactivation kick-out)
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE, -- sha-256 of opaque token; raw token only in cookie
  account_type text NOT NULL CHECK (account_type IN ('founder','member')),
  account_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sessions_account ON sessions(account_type, account_id);

-- Password reset tokens (single-use, hashed, expiring)
CREATE TABLE password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_type text NOT NULL CHECK (account_type IN ('founder','member')),
  account_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Audit log ============
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  actor_type text, -- 'founder' | 'member' | 'system'
  actor_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_actor ON audit_logs(actor_type, actor_id, created_at DESC);

-- ============ Business settings ============
CREATE TABLE business_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES founder_accounts(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Service area configuration (no physical home address published)
CREATE TABLE service_area_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1), -- singleton row
  area_description text NOT NULL DEFAULT 'Our local neighborhood and nearby communities.',
  neighborhoods jsonb NOT NULL DEFAULT '[]'::jsonb, -- list of area names
  updated_by uuid REFERENCES founder_accounts(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Rate limiting (public forms, auth endpoints)
CREATE TABLE rate_limit_hits (
  id bigserial PRIMARY KEY,
  bucket text NOT NULL, -- e.g. 'estimate_form:ip:1.2.3.4'
  window_started_at timestamptz NOT NULL DEFAULT now(),
  count integer NOT NULL DEFAULT 1
);
CREATE INDEX idx_rate_bucket ON rate_limit_hits(bucket, window_started_at DESC);

-- updated_at trigger helper
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_founder_updated BEFORE UPDATE ON founder_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_member_updated BEFORE UPDATE ON member_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_settings_updated BEFORE UPDATE ON business_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_area_updated BEFORE UPDATE ON service_area_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Seed roles
INSERT INTO roles (id, description, is_admin_role) VALUES
  ('OWNER', 'Highest business-level access', true),
  ('CO_FOUNDER', 'Founder-level access', true),
  ('ADMIN', 'Broad operational administration', true),
  ('OPERATIONS_MANAGER', 'Jobs, schedules, assignments, operational records', true),
  ('FINANCE_MANAGER', 'Authorized financial records and reports', true),
  ('CUSTOMER_SERVICE', 'Inquiries, estimates, approved customer records', true),
  ('TEAM_LEADER', 'Assigned team operations', true),
  ('MEMBER', 'Member portal: own jobs, schedule, time, earnings', false);

-- addendum (Phase 4): MFA columns
ALTER TABLE founder_accounts
  ADD COLUMN IF NOT EXISTS totp_secret text,
  ADD COLUMN IF NOT EXISTS totp_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mfa_required boolean NOT NULL DEFAULT true;
ALTER TABLE member_accounts
  ADD COLUMN IF NOT EXISTS totp_secret text,
  ADD COLUMN IF NOT EXISTS totp_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mfa_required boolean NOT NULL DEFAULT false;
