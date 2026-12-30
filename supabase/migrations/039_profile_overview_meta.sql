-- ============================================================================
-- Migration 039: Additive Profile Overview Metadata + Shared Insurance Broker Directory
-- Safe, non-destructive, idempotent. Does NOT modify or drop any existing columns.
-- RLS locked to {service_role} only (admin APIs verify RBAC before using supabaseAdmin()).
-- ============================================================================

-- 1. Customers: additive metadata & core status fields
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS profile_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS customer_type character varying(30) NOT NULL DEFAULT 'individual',
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. Drivers: additive metadata field
ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS profile_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 3. Staff / User Profiles: additive metadata field (passwords remain strictly in auth.users)
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS profile_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 4. Shared Insurance Broker & Relationship Manager Directory
CREATE TABLE IF NOT EXISTS public.crm_insurance_brokers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_name text NOT NULL UNIQUE,
  manager_name text NOT NULL DEFAULT '',
  calling_phone text NOT NULL DEFAULT '',
  whatsapp_phone text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crm_insurance_brokers_active
  ON public.crm_insurance_brokers (is_active, broker_name);

ALTER TABLE public.crm_insurance_brokers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_select_crm_insurance_brokers" ON public.crm_insurance_brokers;
DROP POLICY IF EXISTS "service_role_insert_crm_insurance_brokers" ON public.crm_insurance_brokers;
DROP POLICY IF EXISTS "service_role_update_crm_insurance_brokers" ON public.crm_insurance_brokers;
DROP POLICY IF EXISTS "service_role_delete_crm_insurance_brokers" ON public.crm_insurance_brokers;

CREATE POLICY "service_role_select_crm_insurance_brokers"
  ON public.crm_insurance_brokers FOR SELECT TO service_role USING (true);
CREATE POLICY "service_role_insert_crm_insurance_brokers"
  ON public.crm_insurance_brokers FOR INSERT TO service_role WITH CHECK (true);
CREATE POLICY "service_role_update_crm_insurance_brokers"
  ON public.crm_insurance_brokers FOR UPDATE TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_role_delete_crm_insurance_brokers"
  ON public.crm_insurance_brokers FOR DELETE TO service_role USING (true);

-- Idempotent seed of known brokers & managers
INSERT INTO public.crm_insurance_brokers (broker_name, manager_name, calling_phone, whatsapp_phone)
VALUES
  ('Noori Insurance', 'Noori', '9717553744', '9717553744'),
  ('Square Insurance', 'Kavita Meena', '9783301389', '9783301389'),
  ('Insurance Dekho', '', '', ''),
  ('Other', '', '', '')
ON CONFLICT (broker_name) DO NOTHING;
