-- ============================================================================
-- 029_phase4_bi_branches_staff_commissions.sql (DRAFT — DO NOT EXECUTE WITHOUT APPROVAL)
-- Urgent Taxis CRM Phase 4: Multi-Branch, Staff HR/Payroll, Commissions & Reconciliation
-- Dependencies: 001–028 (user_profiles, roles, bookings, drivers, vendors, actual_fleet, expenses)
-- ============================================================================

BEGIN;

-- 1. MULTI-BRANCH MANAGEMENT
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_code VARCHAR(30) NOT NULL UNIQUE,
  branch_name VARCHAR(150) NOT NULL UNIQUE,
  city VARCHAR(100) NOT NULL,
  address TEXT,
  contact_phone VARCHAR(50),
  contact_email VARCHAR(255),
  manager_user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed initial 7 Urgent Taxis operating branches
INSERT INTO public.branches (branch_code, branch_name, city) VALUES
  ('GZB', 'Ghaziabad', 'Ghaziabad'),
  ('HLD', 'Haldwani', 'Haldwani'),
  ('RMN', 'Ramnagar', 'Ramnagar'),
  ('HDW', 'Haridwar', 'Haridwar'),
  ('DDN', 'Dehradun', 'Dehradun'),
  ('NOI', 'Noida', 'Noida'),
  ('DEL', 'Delhi', 'Delhi')
ON CONFLICT (branch_code) DO NOTHING;

-- Explicit nullable branch_id on operational tables.
-- Historical records remain NULL (unassigned) until explicitly verified.
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE public.actual_fleet ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_branch ON public.bookings(branch_id);
CREATE INDEX IF NOT EXISTS idx_drivers_branch ON public.drivers(branch_id);
CREATE INDEX IF NOT EXISTS idx_vendors_branch ON public.vendors(branch_id);
CREATE INDEX IF NOT EXISTS idx_fleet_branch ON public.actual_fleet(branch_id);
CREATE INDEX IF NOT EXISTS idx_expenses_branch ON public.expenses(branch_id);

-- 2. STAFF MANAGEMENT (Extends existing user_profiles & staff_attendance)
CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  employee_code VARCHAR(30) UNIQUE,
  department VARCHAR(100) NOT NULL,
  designation VARCHAR(100) NOT NULL,
  joining_date DATE NOT NULL,
  employment_status VARCHAR(30) NOT NULL DEFAULT 'active'
    CHECK (employment_status IN ('active', 'on_leave', 'probation', 'resigned', 'terminated')),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  emergency_contact VARCHAR(100),
  base_salary NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (base_salary >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.staff_leaves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  leave_type VARCHAR(50) NOT NULL CHECK (leave_type IN ('casual', 'sick', 'earned', 'unpaid')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_staff_leaves_dates CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.staff_salaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  salary_month VARCHAR(7) NOT NULL, -- YYYY-MM
  gross_amount NUMERIC(12, 2) NOT NULL CHECK (gross_amount >= 0),
  deductions NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  net_payable NUMERIC(12, 2) NOT NULL CHECK (net_payable >= 0),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'hold')),
  payment_reference VARCHAR(100),
  paid_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, salary_month)
);

-- 3. COMMISSION MANAGEMENT (Approval-gated, no auto-settlement)
CREATE TABLE IF NOT EXISTS public.commission_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_name VARCHAR(150) NOT NULL,
  payee_type VARCHAR(30) NOT NULL CHECK (payee_type IN ('driver', 'vendor', 'referral_partner', 'booking_agent', 'branch_operator')),
  calc_type VARCHAR(20) NOT NULL CHECK (calc_type IN ('fixed', 'percentage')),
  calc_basis VARCHAR(30) NOT NULL DEFAULT 'gross_fare' CHECK (calc_basis IN ('gross_fare', 'collected_amount', 'net_contribution')),
  rate_value NUMERIC(12, 2) NOT NULL CHECK (rate_value >= 0),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commission_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  rule_id UUID REFERENCES public.commission_rules(id) ON DELETE SET NULL,
  payee_type VARCHAR(30) NOT NULL CHECK (payee_type IN ('driver', 'vendor', 'referral_partner', 'booking_agent', 'branch_operator')),
  payee_name VARCHAR(150) NOT NULL,
  driver_id UUID REFERENCES public.drivers(id) ON DELETE RESTRICT,
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE RESTRICT,
  user_id UUID REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  basis_amount NUMERIC(12, 2) NOT NULL CHECK (basis_amount >= 0),
  commission_amount NUMERIC(12, 2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'reversed')),
  approved_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  payment_reference VARCHAR(100),
  paid_at TIMESTAMPTZ,
  reversal_reason TEXT,
  reversed_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  reversed_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. RECONCILIATION REVIEW LOGS (Never overwrites financial transactions)
CREATE TABLE IF NOT EXISTS public.reconciliation_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(40) NOT NULL CHECK (entity_type IN ('booking_collection', 'invoice_payment', 'vendor_settlement', 'driver_settlement', 'expense_ledger', 'recovery_ledger')),
  entity_id UUID NOT NULL,
  review_status VARCHAR(30) NOT NULL CHECK (review_status IN ('matched', 'partially_matched', 'unmatched', 'overpaid', 'underpaid', 'needs_review', 'resolved')),
  discrepancy_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT NOT NULL,
  reviewed_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. RLS POLICIES (Fail-closed, role-scoped)
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_leaves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_salaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliation_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ops read branches" ON public.branches FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'fleet_manager', 'billing_clerk']));
CREATE POLICY "Admin manage branches" ON public.branches FOR ALL TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']));

CREATE POLICY "Admin read staff_profiles" ON public.staff_profiles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'admin']));
CREATE POLICY "SuperAdmin manage staff_profiles" ON public.staff_profiles FOR ALL TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']));

CREATE POLICY "Staff read own leaves" ON public.staff_leaves FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'admin']));
CREATE POLICY "Staff insert own leaves" ON public.staff_leaves FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'admin']));
CREATE POLICY "Admin update leaves" ON public.staff_leaves FOR UPDATE TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']));

-- Sensitive salary data restricted strictly to super_admin and finance (or own slip read)
CREATE POLICY "Finance read staff_salaries" ON public.staff_salaries FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'finance']));
CREATE POLICY "Finance manage staff_salaries" ON public.staff_salaries FOR ALL TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'finance'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'finance']));

CREATE POLICY "Finance read commission_rules" ON public.commission_rules FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'finance']));
CREATE POLICY "SuperAdmin manage commission_rules" ON public.commission_rules FOR ALL TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'finance'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'finance']));

CREATE POLICY "Finance read commission_records" ON public.commission_records FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'finance']));
CREATE POLICY "Finance insert commission_records" ON public.commission_records FOR INSERT TO authenticated WITH CHECK (public.has_any_role(ARRAY['super_admin', 'finance', 'admin']));
CREATE POLICY "Finance update commission_records" ON public.commission_records FOR UPDATE TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'finance'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'finance']));

CREATE POLICY "Finance read reconciliation_reviews" ON public.reconciliation_reviews FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'finance']));
CREATE POLICY "Finance write reconciliation_reviews" ON public.reconciliation_reviews FOR INSERT TO authenticated WITH CHECK (public.has_any_role(ARRAY['super_admin', 'finance']));

-- 6. EXPLICIT ROLE GRANTS (RLS enforces row-level access)
REVOKE ALL ON public.branches, public.staff_profiles, public.staff_leaves, public.staff_salaries, public.commission_rules, public.commission_records, public.reconciliation_reviews FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.branches, public.staff_profiles, public.staff_leaves, public.staff_salaries, public.commission_rules, public.commission_records, public.reconciliation_reviews TO authenticated, service_role;

COMMIT;
