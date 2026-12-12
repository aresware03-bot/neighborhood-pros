-- 0002_catalog_crm_estimates.sql — services, pricing, CRM, estimate workflow.

-- ============ Service catalog ============
CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL,
  includes text[] NOT NULL DEFAULT '{}',
  excludes text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE service_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  price_type text NOT NULL CHECK (price_type IN ('starting_at','custom_quote')),
  label text NOT NULL DEFAULT '', -- e.g. 'starting at $40'
  effective_from timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_service_prices_active ON service_prices(service_id, archived_at);

-- ============ CRM ============
CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  preferred_contact_method text NOT NULL DEFAULT 'email'
    CHECK (preferred_contact_method IN ('email','phone','text')),
  email citext,
  phone text,
  service_address text NOT NULL,
  is_demo_record boolean NOT NULL DEFAULT false,
  deactivated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customers_contact_required CHECK (
    (email IS NOT NULL AND email <> '') OR (phone IS NOT NULL AND phone <> '')
  )
);
CREATE INDEX idx_customers_name ON customers(full_name);

CREATE TABLE customer_contact_preferences (
  customer_id uuid PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
  consent_to_contact boolean NOT NULL DEFAULT false,
  preferred_time_window text,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  author_id uuid REFERENCES founder_accounts(id),
  note text NOT NULL,
  is_private boolean NOT NULL DEFAULT true, -- never shown to members
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_customer_notes ON customer_notes(customer_id, created_at DESC);

-- ============ Estimate workflow ============
CREATE TABLE estimate_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES customers(id), -- null until admin links/creates customer
  request_name text NOT NULL,
  request_contact_method text NOT NULL,
  request_contact_detail text NOT NULL,
  service_address text NOT NULL,
  requested_service text NOT NULL, -- free text at submission; linked below if known
  service_id uuid REFERENCES services(id),
  preferred_window text,
  notes text,
  status text NOT NULL DEFAULT 'New' CHECK (status IN (
    'New','Contacted','Needs More Information','Estimate Sent','Approved',
    'Declined','Converted to Job','Closed')),
  assigned_to uuid REFERENCES founder_accounts(id),
  spam_score integer NOT NULL DEFAULT 0,
  is_demo_record boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_estimate_requests_status ON estimate_requests(status, created_at DESC);

CREATE TABLE estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_request_id uuid NOT NULL REFERENCES estimate_requests(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id),
  prepared_by uuid NOT NULL REFERENCES founder_accounts(id),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN
    ('draft','sent','approved','declined','converted','expired')),
  total_cents integer NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  sent_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE estimate_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_id uuid NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  position integer NOT NULL DEFAULT 0
);

CREATE TABLE estimate_status_history (
  id bigserial PRIMARY KEY,
  estimate_request_id uuid NOT NULL REFERENCES estimate_requests(id) ON DELETE CASCADE,
  old_status text,
  new_status text NOT NULL,
  changed_by uuid REFERENCES founder_accounts(id),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_services_updated BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_customers_updated BEFORE UPDATE ON customers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_est_requests_updated BEFORE UPDATE ON estimate_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_estimates_updated BEFORE UPDATE ON estimates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
