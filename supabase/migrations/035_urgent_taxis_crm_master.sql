-- ============================================================================
-- Migration 035: Urgent Taxis Admin CRM — Incremental Master Extension
-- STRICTLY ADDITIVE & BACKWARD-COMPATIBLE.
-- Zero drops, zero deletes, zero overwrites of existing production records.
-- Does NOT modify existing Invoice or Quotation visual tables/layouts.
-- ============================================================================

-- 1. Permanent Reusable Master Dropdowns & Auto-Memory
CREATE TABLE IF NOT EXISTS public.crm_master_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL, -- platform, savaari_panel, route, toll, state_tax, fuel_location, vehicle_model, payment_mode, insurance_company, bank, remark, followup_response, vendor, referrer
  value TEXT NOT NULL,
  normalized_value TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g. { phone, amount, route, seating_capacity, brand, fuel_type, tax_type, state }
  use_count INT NOT NULL DEFAULT 1,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (category, normalized_value)
);
CREATE INDEX IF NOT EXISTS idx_crm_master_options_cat ON public.crm_master_options(category, last_used_at DESC);

-- 2. Reference / Referrer Permanent Database
CREATE TABLE IF NOT EXISTS public.crm_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  normalized_phone TEXT NOT NULL UNIQUE,
  vehicle_details TEXT NULL,
  platform TEXT NULL,
  commission_payable NUMERIC(12,2) NOT NULL DEFAULT 0,
  commission_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Extended Booking Operational & Financial Records (1:1 or standalone)
CREATE TABLE IF NOT EXISTS public.crm_booking_extensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NULL REFERENCES public.bookings(id) ON DELETE SET NULL,
  booking_ref TEXT NULL,
  booking_category TEXT NOT NULL DEFAULT 'our_vehicle' CHECK (booking_category IN ('our_vehicle','outsider','upcoming')),
  status TEXT NOT NULL DEFAULT 'active', -- active, completed, cancelled, converted

  -- Common fields
  booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
  accepted_date DATE NULL,
  pickup_location TEXT NOT NULL,
  drop_location TEXT NOT NULL,
  route_display TEXT NOT NULL,
  trip_type TEXT NOT NULL DEFAULT 'One-Way Outstation',
  total_days INT NOT NULL DEFAULT 1,
  journey_start_date DATE NULL,
  journey_end_date DATE NULL,

  -- Customer
  customer_id UUID NULL,
  customer_name TEXT NULL,
  customer_phone TEXT NULL,
  customer_alt_phone TEXT NULL,
  customer_email TEXT NULL,
  passenger_count INT NOT NULL DEFAULT 1,
  review_followup_status TEXT NOT NULL DEFAULT 'pending',
  review_sent BOOLEAN NOT NULL DEFAULT false,
  feedback_received BOOLEAN NOT NULL DEFAULT false,
  customer_review JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Driver
  driver_id UUID NULL,
  driver_name TEXT NULL,
  driver_phone TEXT NULL,

  -- Vehicle
  vehicle_id UUID NULL,
  vehicle_brand TEXT NULL,
  vehicle_model TEXT NULL,
  vehicle_category TEXT NULL,
  vehicle_number TEXT NULL, -- Always stored UPPERCASE
  seating_capacity INT NULL,
  fuel_type TEXT NULL,

  -- Source / Platform / Savaari / Vendor / Referrer
  platform_name TEXT NOT NULL DEFAULT 'Direct',
  savaari_panel_name TEXT NULL,
  savaari_panel_phone TEXT NULL,
  vendor_id UUID NULL,
  vendor_name TEXT NULL,
  vendor_phone TEXT NULL,
  reference_id UUID NULL REFERENCES public.crm_references(id) ON DELETE SET NULL,
  referrer_name TEXT NULL,
  referrer_phone TEXT NULL,
  referrer_vehicle TEXT NULL,
  referrer_commission NUMERIC(12,2) NOT NULL DEFAULT 0,

  -- Financials
  total_booking_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  my_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  myf_deduction_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  collection_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  cash_collection NUMERIC(12,2) NOT NULL DEFAULT 0,
  online_collection NUMERIC(12,2) NOT NULL DEFAULT 0,
  collection_mode TEXT NULL,
  payment_received_from_platform BOOLEAN NOT NULL DEFAULT false,
  payment_received_date DATE NULL,
  payment_received_account TEXT NULL,
  expected_myf_payout_date DATE NULL,

  -- Advance (Savaari / Upcoming)
  advance_paid BOOLEAN NOT NULL DEFAULT false,
  advance_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  advance_paid_by TEXT NULL,
  advance_mode TEXT NULL,

  -- Multi-entry expenses (Our Vehicle)
  cng_entries JSONB NOT NULL DEFAULT '[]'::jsonb,       -- [{amount, location, datetime}]
  toll_entries JSONB NOT NULL DEFAULT '[]'::jsonb,      -- [{toll_name, amount, route, datetime}]
  state_tax_entries JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{tax_type, state_name, amount, datetime}]
  cng_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  toll_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  state_tax_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  petrol_running_km NUMERIC(10,2) NOT NULL DEFAULT 0,
  petrol_filled_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_charges NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_charges_remarks TEXT NULL,
  total_expense NUMERIC(12,2) NOT NULL DEFAULT 0,

  -- Outsider / Driver payout
  driver_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  driver_paid_flag BOOLEAN NOT NULL DEFAULT false,
  driver_payment_pending NUMERIC(12,2) NOT NULL DEFAULT 0,
  driver_payment_status TEXT NOT NULL DEFAULT 'Pending', -- Paid, Hold, Partial, Pending
  vendor_settlement_payable NUMERIC(12,2) NOT NULL DEFAULT 0,
  vendor_settlement_receivable NUMERIC(12,2) NOT NULL DEFAULT 0,

  -- Profit
  source_profit NUMERIC(12,2) NOT NULL DEFAULT 0,
  net_profit NUMERIC(12,2) NOT NULL DEFAULT 0,

  -- App tracking & penalties (Outsider)
  app_used BOOLEAN NOT NULL DEFAULT false,
  app_tracking JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_penalty NUMERIC(12,2) NOT NULL DEFAULT 0,
  driver_risk_flag BOOLEAN NOT NULL DEFAULT false,

  -- Conversion lineage
  converted_from_id UUID NULL REFERENCES public.crm_booking_extensions(id) ON DELETE SET NULL,
  converted_to_id UUID NULL,
  notes TEXT NULL,
  created_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_booking_ext_cat ON public.crm_booking_extensions(booking_category, booking_date DESC);
CREATE INDEX IF NOT EXISTS idx_crm_booking_ext_driver_phone ON public.crm_booking_extensions(driver_phone);
CREATE INDEX IF NOT EXISTS idx_crm_booking_ext_cust_phone ON public.crm_booking_extensions(customer_phone);
CREATE INDEX IF NOT EXISTS idx_crm_booking_ext_veh ON public.crm_booking_extensions(vehicle_number);

-- 4. Driver Risk Warning & Penalty History
CREATE TABLE IF NOT EXISTS public.crm_driver_warnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NULL,
  driver_name TEXT NOT NULL,
  driver_phone TEXT NOT NULL,
  normalized_phone TEXT NOT NULL,
  crm_booking_id UUID NULL REFERENCES public.crm_booking_extensions(id) ON DELETE SET NULL,
  booking_ref TEXT NULL,
  trip_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reason TEXT NOT NULL,
  penalty_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  severity TEXT NOT NULL DEFAULT 'warning' CHECK (severity IN ('info','warning','critical')),
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_driver_warn_phone ON public.crm_driver_warnings(normalized_phone, resolved);

-- 5. Insurance CRM Clients (Excel-importable, deduped by vehicle_number/mobile)
CREATE TABLE IF NOT EXISTS public.crm_insurance_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  normalized_phone TEXT NOT NULL,
  vehicle_number TEXT NOT NULL, -- Stored UPPERCASE
  normalized_vehicle TEXT NOT NULL UNIQUE,
  vehicle_type TEXT NOT NULL DEFAULT 'Four Wheeler',
  brand TEXT NULL,
  model TEXT NULL,
  variant TEXT NULL,
  fuel_type TEXT NULL,
  registration_date DATE NULL,
  previous_expiry_date DATE NULL,
  last_policy_company TEXT NULL,
  last_claim_status TEXT NULL,
  rc_collected BOOLEAN NOT NULL DEFAULT false,
  last_policy_collected BOOLEAN NOT NULL DEFAULT false,
  documents_collected BOOLEAN NOT NULL DEFAULT false,
  reference_name TEXT NULL,
  reference_number TEXT NULL,
  assigned_staff_name TEXT NULL,
  status TEXT NOT NULL DEFAULT 'Expiring Soon', -- Expiring Soon, Interested, Quote Sent, Payment Pending, Policy Done, Done By Other, Not Interested
  remarks TEXT NULL,
  next_followup_date DATE NULL,
  reminder_active BOOLEAN NOT NULL DEFAULT false,
  policy_done_data JSONB NOT NULL DEFAULT '{}'::jsonb, -- { policy_url, premium_paid, customer_payment, discount, our_profit, payout_expected, payout_received, payout_amount, payout_date }
  import_source TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_ins_expiry ON public.crm_insurance_clients(previous_expiry_date);
CREATE INDEX IF NOT EXISTS idx_crm_ins_phone ON public.crm_insurance_clients(normalized_phone);

-- 6. Insurance Follow-ups (1 to 5 per client)
CREATE TABLE IF NOT EXISTS public.crm_insurance_followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.crm_insurance_clients(id) ON DELETE CASCADE,
  followup_number INT NOT NULL CHECK (followup_number BETWEEN 1 AND 5),
  followup_date DATE NOT NULL DEFAULT CURRENT_DATE,
  staff_name TEXT NULL,
  response TEXT NOT NULL, -- Interested, Not Interested, Call Later, Switched Off, Not Reachable, Already Done, Done By Other
  remarks TEXT NULL,
  next_followup_date DATE NULL,
  reminder_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, followup_number)
);

-- 7. Multiple Insurance Quotations per Vehicle
CREATE TABLE IF NOT EXISTS public.crm_insurance_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.crm_insurance_clients(id) ON DELETE CASCADE,
  platform_name TEXT NOT NULL DEFAULT 'Noori Insurance', -- Noori Insurance, Square Insurance, Insurance Dekho, Other
  insurer_company TEXT NOT NULL,
  net_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_premium NUMERIC(12,2) NOT NULL DEFAULT 0,
  duration_months INT NOT NULL DEFAULT 12,
  ncb_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  idv_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  last_idv_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  customer_discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  our_margin NUMERIC(12,2) NOT NULL DEFAULT 0,
  document_url TEXT NULL,
  status TEXT NOT NULL DEFAULT 'Quote Sent', -- Quote Sent, Payment Pending, Policy Done, Rejected
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_ins_quotes_client ON public.crm_insurance_quotes(client_id);

-- 8. Staff Attendance
CREATE TABLE IF NOT EXISTS public.crm_staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_name TEXT NOT NULL,
  staff_email TEXT NULL,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('present','absent','half_day','leave')),
  check_in_time TEXT NULL,
  check_out_time TEXT NULL,
  gps_location TEXT NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (staff_name, attendance_date)
);

-- 9. Staff Salary Records
CREATE TABLE IF NOT EXISTS public.crm_staff_salary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_name TEXT NOT NULL,
  staff_email TEXT NULL,
  salary_month TEXT NOT NULL, -- YYYY-MM
  basic_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  incentive NUMERIC(12,2) NOT NULL DEFAULT 0,
  penalty NUMERIC(12,2) NOT NULL DEFAULT 0,
  advance NUMERIC(12,2) NOT NULL DEFAULT 0,
  leave_deduction NUMERIC(12,2) NOT NULL DEFAULT 0,
  final_payable NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Paid','Pending')),
  paid_date DATE NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (staff_name, salary_month)
);

-- 10. Staff Tasks
CREATE TABLE IF NOT EXISTS public.crm_staff_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  assigned_to TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low','Medium','High','Urgent')),
  due_date DATE NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','In Progress','Completed','Hold')),
  progress INT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  description TEXT NULL,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  comments JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Persistent Invoice & Quotation Settings & Uploaded Assets (NO layout change)
CREATE TABLE IF NOT EXISTS public.crm_invoice_settings_assets (
  setting_key TEXT PRIMARY KEY,
  setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed reusable Savaari panel defaults idempotently
INSERT INTO public.crm_master_options (category, value, normalized_value, metadata)
VALUES
  ('savaari_panel', 'Mohd Abrar', 'mohd abrar', '{"phone":"8595066033"}'::jsonb),
  ('savaari_panel', 'Imran', 'imran', '{"phone":"9311660799"}'::jsonb),
  ('savaari_panel', 'Mohd Shavej', 'mohd shavej', '{"phone":"9870998802"}'::jsonb)
ON CONFLICT (category, normalized_value) DO NOTHING;

-- Ensure optional CRM roles exist idempotently (matches roles schema: role_code, description)
INSERT INTO public.roles (role_code, description)
VALUES
  ('booking_manager', 'Booking Manager'),
  ('insurance', 'Insurance Staff'),
  ('finance', 'Finance Staff')
ON CONFLICT (role_code) DO NOTHING;

-- Enable RLS (Admin server routes use authenticated/service role checks)
ALTER TABLE public.crm_master_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_booking_extensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_driver_warnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_insurance_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_insurance_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_insurance_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_staff_salary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_staff_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_invoice_settings_assets ENABLE ROW LEVEL SECURITY;

-- Service role full access policies (safe server-side RBAC enforced in API routes)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'crm_master_options','crm_references','crm_booking_extensions',
    'crm_driver_warnings','crm_insurance_clients','crm_insurance_followups',
    'crm_insurance_quotes','crm_staff_attendance','crm_staff_salary',
    'crm_staff_tasks','crm_invoice_settings_assets'
  ] LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS service_role_all_%I ON public.%I; CREATE POLICY service_role_all_%I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
      t, t, t, t
    );
  END LOOP;
END $$;
