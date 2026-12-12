-- 0003_jobs_team_time.sql — jobs, teams/employees, availability, time tracking, earnings.

-- ============ Teams & employees ============
CREATE TABLE employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_account_id uuid UNIQUE REFERENCES member_accounts(id), -- set on activation
  full_name text NOT NULL,
  role_title text NOT NULL DEFAULT 'Team Member',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','suspended')),
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  leader_founder_id uuid REFERENCES founder_accounts(id),
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE team_members (
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id, employee_id)
);

CREATE TABLE pay_rate_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  rate_cents_per_hour integer NOT NULL CHECK (rate_cents_per_hour >= 0),
  effective_from date NOT NULL,
  set_by uuid NOT NULL REFERENCES founder_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_pay_rate ON pay_rate_history(employee_id, effective_from DESC);

-- Current approved rate helper view
CREATE VIEW current_pay_rates AS
SELECT DISTINCT ON (employee_id) employee_id, rate_cents_per_hour, effective_from
FROM pay_rate_history WHERE effective_from <= CURRENT_DATE
ORDER BY employee_id, effective_from DESC;

-- ============ Jobs ============
CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_number bigserial UNIQUE,
  customer_id uuid NOT NULL REFERENCES customers(id),
  estimate_id uuid REFERENCES estimates(id),
  service_id uuid REFERENCES services(id),
  title text NOT NULL,
  scope text NOT NULL DEFAULT '',
  service_address text NOT NULL,
  scheduled_date date,
  start_window text, -- e.g. '9:00-11:00'
  approved_price_cents integer CHECK (approved_price_cents IS NULL OR approved_price_cents >= 0),
  customer_instructions text NOT NULL DEFAULT '',   -- safe-to-share operational notes
  internal_instructions text NOT NULL DEFAULT '',   -- founder-only
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN (
    'Draft','Scheduled','Assigned','Accepted','On the Way','Arrived',
    'In Progress','Completed','Needs Assistance','Unable to Complete','Cancelled')),
  completion_notes text,
  is_demo_record boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES founder_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_jobs_status_date ON jobs(status, scheduled_date);
CREATE INDEX idx_jobs_customer ON jobs(customer_id);

CREATE TABLE job_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  acknowledged_at timestamptz,
  assigned_by uuid NOT NULL REFERENCES founder_accounts(id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, employee_id)
);
CREATE INDEX idx_job_assignments_employee ON job_assignments(employee_id);

CREATE TABLE job_status_history (
  id bigserial PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  old_status text,
  new_status text NOT NULL,
  changed_by_founder uuid REFERENCES founder_accounts(id),
  changed_by_employee uuid REFERENCES employees(id),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_job_status_history ON job_status_history(job_id, created_at DESC);

CREATE TABLE job_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  author_founder uuid REFERENCES founder_accounts(id),
  author_employee uuid REFERENCES employees(id),
  note text NOT NULL,
  visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','assigned_team')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Allowed member-side transitions enforced in SQL for reuse by app + tests
CREATE OR REPLACE FUNCTION member_can_transition(old_status text, new_status text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT (old_status, new_status) IN (
    ('Assigned','Accepted'), ('Accepted','On the Way'), ('On the Way','Arrived'),
    ('Arrived','In Progress'), ('In Progress','Completed'),
    ('In Progress','Needs Assistance'), ('Accepted','Needs Assistance'),
    ('On the Way','Unable to Complete'), ('Arrived','Unable to Complete'),
    ('In Progress','Unable to Complete')
  );
$$;

-- ============ Availability & time-off ============
CREATE TABLE availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  available_from time NOT NULL,
  available_to time NOT NULL,
  CHECK (available_from < available_to),
  UNIQUE (employee_id, weekday, available_from)
);

CREATE TABLE time_off_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined')),
  decided_by uuid REFERENCES founder_accounts(id),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

-- ============ Time tracking ============
CREATE TABLE time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  job_id uuid REFERENCES jobs(id) ON DELETE SET NULL,
  worked_on date NOT NULL,
  clock_in timestamptz NOT NULL,
  clock_out timestamptz, -- null = active clock-in
  break_minutes integer NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN
    ('draft','submitted','approved','needs_correction','rejected')),
  correction_note text,
  approved_by uuid REFERENCES founder_accounts(id),
  approved_at timestamptz,
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- clock_out must be after clock_in when present
  CHECK (clock_out IS NULL OR clock_out > clock_in)
);
CREATE INDEX idx_time_entries_employee ON time_entries(employee_id, worked_on DESC);
-- one active clock-in per employee
CREATE UNIQUE INDEX idx_time_entries_active
  ON time_entries(employee_id) WHERE clock_out IS NULL;

-- Append-only edit history for time entries
CREATE TABLE time_entry_audit (
  id bigserial PRIMARY KEY,
  time_entry_id uuid NOT NULL REFERENCES time_entries(id) ON DELETE CASCADE,
  changed_by_employee uuid REFERENCES employees(id),
  changed_by_founder uuid REFERENCES founder_accounts(id),
  change_kind text NOT NULL, -- 'created','edited','submitted','approved','rejected','correction_requested'
  old_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  new_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_time_entry_audit ON time_entry_audit(time_entry_id, created_at);

-- ============ Earnings (summary, computed from approved entries) ============
CREATE VIEW earnings_summary AS
SELECT te.employee_id,
       date_trunc('month', te.worked_on)::date AS period_month,
       SUM(EXTRACT(EPOCH FROM (te.clock_out - te.clock_in))/3600
           - te.break_minutes/60.0) FILTER (WHERE te.status = 'submitted') AS submitted_hours,
       SUM(EXTRACT(EPOCH FROM (te.clock_out - te.clock_in))/3600
           - te.break_minutes/60.0) FILTER (WHERE te.status = 'approved') AS approved_hours
FROM time_entries te
WHERE te.clock_out IS NOT NULL
GROUP BY te.employee_id, date_trunc('month', te.worked_on)::date;

CREATE TRIGGER trg_employees_updated BEFORE UPDATE ON employees
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_jobs_updated BEFORE UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_time_entries_updated BEFORE UPDATE ON time_entries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
