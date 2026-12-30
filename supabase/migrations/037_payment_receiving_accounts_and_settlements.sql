-- Additive Migration 037 (renumbered from colliding 030_payment_receiving_accounts_and_settlements.sql)
-- Schema for Payment Receiving Accounts, Driver Collection Records,
-- Trip Settlements, and Booking Fare Amendment Logs.
-- Depends on: bookings(id), drivers(id).

CREATE TABLE IF NOT EXISTS public.payment_receiving_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('CASH', 'BANK', 'UPI', 'PAYMENT_GATEWAY', 'OTHER')),
  holder_name text NOT NULL,
  bank_name text,
  masked_account_number text,
  ifsc_code text,
  upi_id text,
  gateway_name text,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_receiving_accounts_active
  ON public.payment_receiving_accounts (is_active, account_type);

CREATE TABLE IF NOT EXISTS public.driver_collection_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  driver_id uuid REFERENCES public.drivers(id),
  amount_collected numeric(12,2) NOT NULL CHECK (amount_collected >= 0),
  payment_mode text NOT NULL CHECK (payment_mode IN ('CASH', 'UPI', 'BANK_TRANSFER', 'OTHER')),
  transaction_reference text,
  collected_at timestamptz NOT NULL DEFAULT now(),
  remarks text,
  proof_url text,
  recorded_by uuid,
  verified_by uuid,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_driver_collection_unique_ref
  ON public.driver_collection_records (booking_id, transaction_reference)
  WHERE transaction_reference IS NOT NULL AND transaction_reference <> '';

CREATE TABLE IF NOT EXISTS public.trip_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  driver_id uuid REFERENCES public.drivers(id),
  vehicle_id uuid,
  accepted_fare numeric(12,2) NOT NULL,
  approved_extra_charges numeric(12,2) NOT NULL DEFAULT 0,
  approved_discounts numeric(12,2) NOT NULL DEFAULT 0,
  final_payable numeric(12,2) NOT NULL,
  verified_advance_received numeric(12,2) NOT NULL DEFAULT 0,
  verified_driver_collected numeric(12,2) NOT NULL DEFAULT 0,
  other_verified_payments numeric(12,2) NOT NULL DEFAULT 0,
  total_verified_received numeric(12,2) NOT NULL DEFAULT 0,
  customer_outstanding numeric(12,2) NOT NULL DEFAULT 0,
  overpayment_amount numeric(12,2) NOT NULL DEFAULT 0,
  final_payment_status text NOT NULL CHECK (final_payment_status IN ('UNPAID', 'PARTIALLY_PAID', 'FULLY_PAID', 'OVERPAID')),
  completed_at timestamptz,
  final_odometer integer,
  extra_km numeric(10,2) DEFAULT 0,
  extra_waiting_hours numeric(10,2) DEFAULT 0,
  parking_charges numeric(12,2) DEFAULT 0,
  remarks text,
  settled_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.booking_fare_amendment_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  previous_fare numeric(12,2) NOT NULL,
  new_fare numeric(12,2) NOT NULL,
  reason text NOT NULL,
  amended_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_receiving_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_collection_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_fare_amendment_logs ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'payment_receiving_accounts',
    'driver_collection_records',
    'trip_settlements',
    'booking_fare_amendment_logs'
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
