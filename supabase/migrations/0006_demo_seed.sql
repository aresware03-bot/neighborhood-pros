-- 0006_demo_seed.sql — DEMO DATA ONLY. Clearly labelled, production-safe.
--
-- Guard: this file aborts unless the session has app.demo_seed = 'approved'
-- AND the database is in demo mode (checked by the app's seed script, which
-- also requires DEMO_MODE=true). Production migrations against a real Supabase
-- project will simply skip this file (DO block returns early).
DO $$
BEGIN
  IF COALESCE(current_setting('app.demo_seed', true), '') <> 'approved' THEN
    RAISE NOTICE 'SKIPPED: demo seed not approved for this run (set app.demo_seed=approved)';
    RETURN;
  END IF;

  -- ============ Roles/permissions matrix (demo of least privilege) ============
  INSERT INTO permissions (id, description) VALUES
    ('dashboard.read','View admin overview'),
    ('crm.read','View customer records'),
    ('crm.write','Edit customer records'),
    ('estimates.read','View estimate requests'),
    ('estimates.write','Prepare/edit estimates'),
    ('jobs.read','View jobs'),
    ('jobs.write','Create/edit jobs'),
    ('jobs.assign','Assign team members'),
    ('team.read','View employee records'),
    ('team.write','Manage employee records'),
    ('payrates.read','View pay rates'),
    ('payrates.write','Edit pay rates'),
    ('timerecords.approve','Approve time entries'),
    ('finance.read','View financial records'),
    ('finance.write','Record financial transactions'),
    ('inventory.manage','Manage inventory'),
    ('memberships.manage','Manage memberships/loyalty/referrals'),
    ('feedback.manage','Manage feedback/testimonials'),
    ('analytics.read','View analytics'),
    ('settings.manage','Edit business settings'),
    ('users.manage','Manage admin accounts/roles'),
    ('audit.read','Read audit log')
  ON CONFLICT DO NOTHING;

  INSERT INTO role_permissions (role_id, permission_id) VALUES
    -- OWNER/CO_FOUNDER: everything
    ('OWNER','dashboard.read'),('OWNER','crm.read'),('OWNER','crm.write'),
    ('OWNER','estimates.read'),('OWNER','estimates.write'),('OWNER','jobs.read'),
    ('OWNER','jobs.write'),('OWNER','jobs.assign'),('OWNER','team.read'),
    ('OWNER','team.write'),('OWNER','payrates.read'),('OWNER','payrates.write'),
    ('OWNER','timerecords.approve'),('OWNER','finance.read'),('OWNER','finance.write'),
    ('OWNER','inventory.manage'),('OWNER','memberships.manage'),('OWNER','feedback.manage'),
    ('OWNER','analytics.read'),('OWNER','settings.manage'),('OWNER','users.manage'),
    ('OWNER','audit.read'),
    ('CO_FOUNDER','dashboard.read'),('CO_FOUNDER','crm.read'),('CO_FOUNDER','crm.write'),
    ('CO_FOUNDER','estimates.read'),('CO_FOUNDER','estimates.write'),('CO_FOUNDER','jobs.read'),
    ('CO_FOUNDER','jobs.write'),('CO_FOUNDER','jobs.assign'),('CO_FOUNDER','team.read'),
    ('CO_FOUNDER','team.write'),('CO_FOUNDER','payrates.read'),('CO_FOUNDER','payrates.write'),
    ('CO_FOUNDER','timerecords.approve'),('CO_FOUNDER','finance.read'),('CO_FOUNDER','finance.write'),
    ('CO_FOUNDER','inventory.manage'),('CO_FOUNDER','memberships.manage'),('CO_FOUNDER','feedback.manage'),
    ('CO_FOUNDER','analytics.read'),('CO_FOUNDER','settings.manage'),('CO_FOUNDER','users.manage'),
    ('CO_FOUNDER','audit.read'),
    -- ADMIN: broad ops but NOT users.manage, NOT payrates.write
    ('ADMIN','dashboard.read'),('ADMIN','crm.read'),('ADMIN','crm.write'),
    ('ADMIN','estimates.read'),('ADMIN','estimates.write'),('ADMIN','jobs.read'),
    ('ADMIN','jobs.write'),('ADMIN','jobs.assign'),('ADMIN','team.read'),
    ('ADMIN','team.write'),('ADMIN','payrates.read'),('ADMIN','timerecords.approve'),
    ('ADMIN','finance.read'),('ADMIN','finance.write'),('ADMIN','inventory.manage'),
    ('ADMIN','memberships.manage'),('ADMIN','feedback.manage'),('ADMIN','analytics.read'),
    ('ADMIN','settings.manage'),('ADMIN','audit.read'),
    -- OPERATIONS_MANAGER: ops only, no finance/payrates
    ('OPERATIONS_MANAGER','dashboard.read'),('OPERATIONS_MANAGER','crm.read'),
    ('OPERATIONS_MANAGER','estimates.read'),('OPERATIONS_MANAGER','jobs.read'),
    ('OPERATIONS_MANAGER','jobs.write'),('OPERATIONS_MANAGER','jobs.assign'),
    ('OPERATIONS_MANAGER','team.read'),('OPERATIONS_MANAGER','inventory.manage'),
    ('OPERATIONS_MANAGER','analytics.read'),
    -- FINANCE_MANAGER: finance only
    ('FINANCE_MANAGER','dashboard.read'),('FINANCE_MANAGER','finance.read'),
    ('FINANCE_MANAGER','finance.write'),('FINANCE_MANAGER','payrates.read'),
    ('FINANCE_MANAGER','analytics.read'),('FINANCE_MANAGER','timerecords.approve'),
    -- CUSTOMER_SERVICE: CRM + estimates
    ('CUSTOMER_SERVICE','dashboard.read'),('CUSTOMER_SERVICE','crm.read'),
    ('CUSTOMER_SERVICE','crm.write'),('CUSTOMER_SERVICE','estimates.read'),
    ('CUSTOMER_SERVICE','estimates.write'),
    -- TEAM_LEADER (founder portal): limited ops on own team
    ('TEAM_LEADER','dashboard.read'),('TEAM_LEADER','jobs.read'),
    ('TEAM_LEADER','team.read');

  -- ============ Demo founder accounts (passwords set by seed script) ============
  -- placeholder hashes replaced by scripts/db/seed.ts with argon2id hashes
  INSERT INTO founder_accounts (email, password_hash, full_name, role_id, is_demo_account, activated_at)
  VALUES
    ('owner@neighborhoodpros.test', 'SET_BY_SEED_SCRIPT', 'Demo Owner', 'OWNER', true, now()),
    ('ops@neighborhoodpros.test',   'SET_BY_SEED_SCRIPT', 'Demo Ops Manager', 'OPERATIONS_MANAGER', true, now()),
    ('finance@neighborhoodpros.test','SET_BY_SEED_SCRIPT', 'Demo Finance Manager', 'FINANCE_MANAGER', true, now());

  -- ============ Demo services & prices ============
  INSERT INTO services (slug, name, description, includes, excludes, display_order) VALUES
    ('leaf-yard-cleanup','Leaf and Yard Cleanup',
     'Raking, bagging, and light tidying of leaves and small debris in your yard.',
     ARRAY['Raking and collecting leaves','Bagging yard debris','Light sweep of walkways'],
     ARRAY['Large tree branch removal','Heavy construction debris','Use of power chainsaws'], 1),
    ('car-washing','Basic Car Washing',
     'Exterior hand wash of your car in your driveway.',
     ARRAY['Exterior hand wash','Rinse and dry','Window wipe-down (exterior)'],
     ARRAY['Interior detailing','Waxing or polishing','Engine cleaning'], 2),
    ('porch-driveway-sweeping','Porch and Driveway Sweeping',
     'Sweeping of porch, steps, and driveway surfaces.',
     ARRAY['Porch and step sweeping','Driveway sweeping','Cobweb removal at entry level'],
     ARRAY['Pressure washing','Garage interiors'], 3),
    ('trash-bin-cleaning','Trash Bin Cleaning',
     'Rinsing and deodorizing of trash and recycling bins.',
     ARRAY['Rinse-out of bins','Mild deodorizer','Lid wipe-down'],
     ARRAY['Hazardous material handling','Bin repairs'], 4),
    ('outdoor-odd-jobs','Small Outdoor Odd Jobs',
     'Small, safe outdoor tasks — ask us and we will confirm what we can help with.',
     ARRAY['Moving light patio items','Watering plants','Simple outdoor tidy-ups'],
     ARRAY['Roof or gutter work','Electrical or plumbing work','Ladder work above step height','Hazardous materials'], 5);

  INSERT INTO service_prices (service_id, price_cents, price_type, label)
  SELECT id, 4000, 'starting_at', 'Starting at $40' FROM services WHERE slug='leaf-yard-cleanup';
  INSERT INTO service_prices (service_id, price_cents, price_type, label)
  SELECT id, 2500, 'starting_at', 'Starting at $25' FROM services WHERE slug='car-washing';
  INSERT INTO service_prices (service_id, price_cents, price_type, label)
  SELECT id, 2000, 'starting_at', 'Starting at $20' FROM services WHERE slug='porch-driveway-sweeping';
  INSERT INTO service_prices (service_id, price_cents, price_type, label)
  SELECT id, 1500, 'starting_at', 'Starting at $15 per bin' FROM services WHERE slug='trash-bin-cleaning';
  INSERT INTO service_prices (service_id, price_cents, price_type, label)
  SELECT id, 0, 'custom_quote', 'Custom quote' FROM services WHERE slug='outdoor-odd-jobs';

  -- ============ Demo membership plans (unpublished — illustrative only) ============
  INSERT INTO membership_plans (name, monthly_price_cents, visits_per_month, visit_minutes,
    add_on_discount_percent, scheduling_priority, description, is_published, is_demo_record) VALUES
    ('Neighborhood Basic', 2900, 1, 30, 5, 1,
     'One scheduled visit per month with up to 30 minutes of eligible basic maintenance.', false, true),
    ('Neighborhood Plus', 5900, 2, 30, 10, 2,
     'Two scheduled visits per month, up to 30 minutes each, with priority scheduling.', false, true),
    ('Neighborhood Premium', 9900, 4, 30, 15, 3,
     'Four scheduled visits per month, up to 30 minutes each, highest priority, periodic check-in.', false, true);

  -- ============ Service area (placeholder, configurable) ============
  INSERT INTO service_area_settings (id, area_description, neighborhoods)
  VALUES (1, 'DEMO: Our local neighborhood and nearby communities. Configure in admin settings.',
          '["Demo Neighborhood (configure in settings)"]'::jsonb)
  ON CONFLICT (id) DO UPDATE SET area_description = EXCLUDED.area_description;

  -- ============ Business settings ============
  INSERT INTO business_settings (key, value) VALUES
    ('contact_channel', '{"email":"DEMO-configure@example.com","phone":""}'::jsonb),
    ('estimate_ack_note', '"Your request was recorded. Our team will follow up manually (demo default)."')
  ON CONFLICT (key) DO NOTHING;
END $$;
