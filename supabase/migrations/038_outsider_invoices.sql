-- Additive Migration 038 (renumbered from colliding 031_outsider_invoices.sql)
-- Schema for Outsider (Third-Party) Invoices & Partial Settlements.
-- Depends on: 028_khata_and_inventory.sql (khata_parties(id)).

CREATE TABLE IF NOT EXISTS public.outsider_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  party_name text NOT NULL,
  contact_phone text,
  contact_email text,
  khata_party_id uuid REFERENCES public.khata_parties(id),
  direction text NOT NULL CHECK (direction IN ('they_owe_us', 'we_owe_them')),
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  service_description text NOT NULL,
  quantity numeric(10,2) NOT NULL DEFAULT 1,
  rate numeric(12,2) NOT NULL DEFAULT 0,
  taxable_value numeric(12,2) NOT NULL DEFAULT 0,
  gst_amount numeric(12,2) NOT NULL DEFAULT 0,
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  paid_amount numeric(12,2) NOT NULL DEFAULT 0,
  outstanding_amount numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PARTIALLY_PAID', 'FULLY_PAID')),
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.outsider_invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outsider_invoice_id uuid NOT NULL REFERENCES public.outsider_invoices(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_mode text NOT NULL,
  transaction_reference text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.outsider_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outsider_invoice_payments ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'outsider_invoices',
    'outsider_invoice_payments'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "service_role_select_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "service_role_insert_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "service_role_update_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('DROP POLICY IF EXISTS "service_role_delete_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_select_%s" ON public.%I FOR SELECT TO service_role USING (true);', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_insert_%s" ON public.%I FOR INSERT TO service_role WITH CHECK (true);', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_update_%s" ON public.%I FOR UPDATE TO service_role USING (true) WITH CHECK (true);', tbl, tbl);
    EXECUTE format('CREATE POLICY "service_role_delete_%s" ON public.%I FOR DELETE TO service_role USING (true);', tbl, tbl);
  END LOOP;
END $$;
