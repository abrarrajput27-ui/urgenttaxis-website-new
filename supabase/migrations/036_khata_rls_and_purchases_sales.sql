-- Additive Migration 036 (renumbered from colliding 029_khata_rls_and_purchases_sales.sql)
-- Hardened RLS policies, Purchases, Sales & Audit Logs for Khata & Inventory.
-- Depends on: 028_khata_and_inventory.sql
-- Strictly additive: does not alter any existing Urgent Taxis tables.

CREATE TABLE IF NOT EXISTS public.khata_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES public.khata_parties(id) ON DELETE RESTRICT,
  invoice_number TEXT NOT NULL,
  purchase_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid')),
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.khata_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.khata_parties(id) ON DELETE RESTRICT,
  invoice_number TEXT UNIQUE NOT NULL,
  sale_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  received_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partially_paid', 'paid')),
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.khata_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  actor_id UUID,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.khata_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_audit_logs ENABLE ROW LEVEL SECURITY;

-- Hardened RLS: All Khata & Inventory access goes through server-side Next.js API routes
-- protected by requireAdminRoles(...) + supabaseAdmin() (service_role).
-- Direct PostgREST access by anon or arbitrary authenticated users is DENIED on
-- SELECT, INSERT, UPDATE, and DELETE.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'khata_parties',
    'khata_accounts',
    'khata_ledger_entries',
    'khata_expenses',
    'khata_purchases',
    'khata_sales',
    'khata_audit_logs',
    'inventory_items',
    'inventory_stock_transactions'
  ]
  LOOP
    -- Remove legacy overly permissive authenticated policy
    EXECUTE format('DROP POLICY IF EXISTS "admin_all_%s" ON public.%I;', tbl, tbl);
    -- Remove any prior hardened policy names for idempotency
    EXECUTE format('DROP POLICY IF EXISTS "service_role_select_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "service_role_insert_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "service_role_update_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "service_role_delete_%s" ON public.%I;', tbl, tbl);
    -- Explicit per-command service_role policies (no USING (true) for authenticated/anon)
    EXECUTE format('CREATE POLICY "service_role_select_%s" ON public.%I FOR SELECT TO service_role USING (true);', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_insert_%s" ON public.%I FOR INSERT TO service_role WITH CHECK (true);', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_update_%s" ON public.%I FOR UPDATE TO service_role USING (true) WITH CHECK (true);', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_delete_%s" ON public.%I FOR DELETE TO service_role USING (true);', tbl, tbl);
  END LOOP;
END $$;
