-- 0004_memberships_finance_engagement.sql — memberships, loyalty, referrals,
-- finance, inventory, feedback, announcements, notifications.

-- ============ Memberships / loyalty / referrals ============
CREATE TABLE membership_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  monthly_price_cents integer NOT NULL CHECK (monthly_price_cents >= 0),
  visits_per_month integer NOT NULL CHECK (visits_per_month BETWEEN 0 AND 31),
  visit_minutes integer NOT NULL DEFAULT 30 CHECK (visit_minutes > 0),
  add_on_discount_percent integer NOT NULL DEFAULT 0 CHECK (add_on_discount_percent BETWEEN 0 AND 100),
  scheduling_priority integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT false, -- disabled until business is ready
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES membership_plans(id),
  status text NOT NULL DEFAULT 'pending_payment' CHECK (status IN
    ('pending_payment','active','paused','cancelled','expired')),
  visits_used_this_period integer NOT NULL DEFAULT 0 CHECK (visits_used_this_period >= 0),
  period_start date,
  billing_status text NOT NULL DEFAULT 'manual' CHECK (billing_status IN
    ('manual','provider_active','past_due','cancelled')),
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, plan_id)
);

CREATE TABLE membership_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  membership_id uuid NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
  job_id uuid REFERENCES jobs(id),
  visit_date date NOT NULL,
  minutes_used integer NOT NULL CHECK (minutes_used >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE loyalty_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
  completed_paid_jobs integer NOT NULL DEFAULT 0,
  reward_balance integer NOT NULL DEFAULT 0 CHECK (reward_balance >= 0),
  is_demo_record boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE loyalty_transactions (
  id bigserial PRIMARY KEY,
  loyalty_account_id uuid NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('accrual','redemption','adjustment')),
  points integer NOT NULL,
  reason text NOT NULL,
  created_by uuid REFERENCES founder_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_customer_id uuid NOT NULL REFERENCES customers(id),
  referred_customer_id uuid NOT NULL REFERENCES customers(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','rejected')),
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referred_customer_id), -- a customer can only be referred once
  CHECK (referrer_customer_id <> referred_customer_id) -- no self-referrals
);

CREATE TABLE referral_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid NOT NULL UNIQUE REFERENCES referrals(id) ON DELETE CASCADE,
  reward_description text NOT NULL,
  granted_by uuid REFERENCES founder_accounts(id),
  granted_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Finance ============
CREATE TABLE financial_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('revenue','expense'))
);

CREATE TABLE payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id),
  job_id uuid REFERENCES jobs(id),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  method text NOT NULL DEFAULT 'manual' CHECK (method IN ('manual','provider')),
  provider_reference text, -- from payment provider; NEVER raw card data
  recorded_by uuid NOT NULL REFERENCES founder_accounts(id),
  is_demo_record boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES financial_categories(id),
  description text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  spent_on date NOT NULL,
  recorded_by uuid NOT NULL REFERENCES founder_accounts(id),
  receipt_note text,
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_record_id uuid NOT NULL REFERENCES payment_records(id),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  reason text NOT NULL,
  approved_by uuid NOT NULL REFERENCES founder_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Inventory ============
CREATE TABLE inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  quantity numeric NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  condition_note text NOT NULL DEFAULT '',
  custodian_employee_id uuid REFERENCES employees(id),
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE inventory_movements (
  id bigserial PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  delta numeric NOT NULL, -- +purchase, -consumption
  reason text NOT NULL,
  recorded_by uuid NOT NULL REFERENCES founder_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Feedback / complaints / testimonials ============
CREATE TABLE feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES customers(id),
  job_id uuid REFERENCES jobs(id),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL,
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id),
  job_id uuid REFERENCES jobs(id),
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE complaint_resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  resolution text NOT NULL,
  resolved_by uuid NOT NULL REFERENCES founder_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id),
  quote text NOT NULL,
  attribution_name text NOT NULL,
  is_approved boolean NOT NULL DEFAULT false, -- never auto-publish
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Announcements & notifications ============
CREATE TABLE announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  audience text NOT NULL DEFAULT 'all_members' CHECK (audience IN ('all_members','team')),
  team_id uuid REFERENCES teams(id),
  requires_acknowledgement boolean NOT NULL DEFAULT false,
  published_by uuid NOT NULL REFERENCES founder_accounts(id),
  published_at timestamptz NOT NULL DEFAULT now(),
  is_demo_record boolean NOT NULL DEFAULT false
);

CREATE TABLE announcement_acknowledgements (
  announcement_id uuid NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  acknowledged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, employee_id)
);

CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  recipient_type text NOT NULL CHECK (recipient_type IN ('founder','member')),
  recipient_id uuid NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link_path text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_recipient
  ON notifications(recipient_type, recipient_id, created_at DESC);

CREATE TRIGGER trg_plans_updated BEFORE UPDATE ON membership_plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_memberships_updated BEFORE UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_loyalty_updated BEFORE UPDATE ON loyalty_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_inventory_updated BEFORE UPDATE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_complaints_updated BEFORE UPDATE ON complaints
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
