-- ============================================================================
-- 030_phase5_portals_and_feedback.sql (DRAFT — DO NOT EXECUTE WITHOUT APPROVAL)
-- Urgent Taxis CRM Phase 5: Customer, Driver & Vendor Portals + Booking Feedback
-- Dependencies: 001–029 (roles, user_profiles, customers, drivers, vendors,
--               actual_fleet, bookings, fleet_assignments, has_any_role)
-- ============================================================================

BEGIN;

-- 1. ADD PORTAL ROLES SAFELY & IDEMPOTENTLY
INSERT INTO public.roles (role_code, description) VALUES
  ('customer', 'Authenticated customer portal user with read access to own bookings/invoices and feedback submission'),
  ('driver', 'Authenticated driver portal user with access to own assigned trips, payouts, and documents'),
  ('vendor', 'Authenticated vendor portal user with access to own fleet, assigned trips, and vendor settlements')
ON CONFLICT (role_code) DO NOTHING;

-- 2. ADD NULLABLE UNIQUE user_id LINKS TO customers, drivers, vendors
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL;
ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL;
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_user_id ON public.customers(user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_drivers_user_id ON public.drivers(user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_vendors_user_id ON public.vendors(user_id) WHERE user_id IS NOT NULL;

-- 3. CREATE booking_feedback TABLE
CREATE TABLE IF NOT EXISTS public.booking_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  driver_id UUID REFERENCES public.drivers(id) ON DELETE SET NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_feedback_customer ON public.booking_feedback(customer_id);
CREATE INDEX IF NOT EXISTS idx_booking_feedback_driver ON public.booking_feedback(driver_id);

-- 4. NON-RECURSIVE SECURITY DEFINER IDENTITY HELPERS
CREATE OR REPLACE FUNCTION public.my_customer_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.customers WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.my_driver_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.drivers WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.my_vendor_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.vendors WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.driver_owns_booking(p_booking_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.fleet_assignments fa
    WHERE fa.booking_id = p_booking_id
      AND fa.driver_id = public.my_driver_id()
  );
$$;

CREATE OR REPLACE FUNCTION public.vendor_owns_booking(p_booking_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.fleet_assignments fa
    JOIN public.actual_fleet af ON af.id = fa.fleet_id
    WHERE fa.booking_id = p_booking_id
      AND af.vendor_id = public.my_vendor_id()
  );
$$;

CREATE OR REPLACE FUNCTION public.driver_assigned_fleet(p_fleet_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.fleet_assignments fa
    WHERE fa.fleet_id = p_fleet_id
      AND fa.driver_id = public.my_driver_id()
  );
$$;

REVOKE ALL ON FUNCTION public.my_customer_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_driver_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_vendor_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.driver_owns_booking(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vendor_owns_booking(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.driver_assigned_fleet(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.my_customer_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_driver_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_vendor_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.driver_owns_booking(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_owns_booking(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.driver_assigned_fleet(UUID) TO authenticated;

-- 5. DRIVER STATUS TRANSITION GUARD TRIGGER (Enforces BookingStatusMachine in DB)
CREATE OR REPLACE FUNCTION public.enforce_driver_booking_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Admin/ops roles retain full operational update rights
  IF public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager', 'dispatcher', 'fleet_manager']) THEN
    RETURN NEW;
  END IF;

  -- Non-admin (driver) updates: must own the booking and may only advance assigned->on_trip or on_trip->completed
  IF NOT public.driver_owns_booking(OLD.id) THEN
    RAISE EXCEPTION 'Forbidden: booking not assigned to current driver';
  END IF;

  IF (OLD.status = 'assigned' AND NEW.status = 'on_trip')
     OR (OLD.status = 'on_trip' AND NEW.status = 'completed') THEN
    -- Prevent tampering with any non-status booking fields (only status and updated_at may change)
    IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
      RAISE EXCEPTION 'Forbidden: drivers cannot modify booking terms or payment status';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid driver status transition from % to %', OLD.status, NEW.status;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_driver_booking_transition ON public.bookings;
CREATE TRIGGER trg_enforce_driver_booking_transition
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_driver_booking_transition();

-- 6. STRICT PORTAL RLS POLICIES (Additive to 028 admin policies; zero conflict)
ALTER TABLE public.booking_feedback ENABLE ROW LEVEL SECURITY;

-- booking_feedback: Admin read + Customer read/insert own completed booking only
CREATE POLICY "Ops read booking_feedback"
  ON public.booking_feedback FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager', 'dispatcher']));

CREATE POLICY "Customer read own booking_feedback"
  ON public.booking_feedback FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['customer']) AND customer_id = public.my_customer_id());

CREATE POLICY "Customer insert own completed booking_feedback"
  ON public.booking_feedback FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['customer'])
    AND customer_id = public.my_customer_id()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_feedback.booking_id
        AND b.customer_id = public.my_customer_id()
        AND b.status = 'completed'
    )
    AND (
      driver_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.fleet_assignments fa
        WHERE fa.booking_id = booking_feedback.booking_id
          AND fa.driver_id = booking_feedback.driver_id
      )
    )
  );

-- customers: Customer reads own profile only (cannot reassign user_id)
CREATE POLICY "Customer select own profile"
  ON public.customers FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['customer']) AND user_id = auth.uid());

-- drivers: Driver reads own profile only; Vendor reads own drivers only
CREATE POLICY "Driver select own profile"
  ON public.drivers FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['driver']) AND user_id = auth.uid());

CREATE POLICY "Vendor select own drivers"
  ON public.drivers FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['vendor']) AND vendor_id = public.my_vendor_id());

-- vendors: Vendor reads own profile only
CREATE POLICY "Vendor select own profile"
  ON public.vendors FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['vendor']) AND user_id = auth.uid());

-- actual_fleet: Vendor reads own vehicles only; Driver reads assigned vehicle only (non-recursive)
CREATE POLICY "Vendor select own fleet"
  ON public.actual_fleet FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['vendor']) AND vendor_id = public.my_vendor_id());

CREATE POLICY "Driver select assigned fleet"
  ON public.actual_fleet FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['driver']) AND public.driver_assigned_fleet(id));

-- bookings: Scoped read for Customer, Driver, Vendor; Scoped status update for Driver
CREATE POLICY "Customer select own bookings"
  ON public.bookings FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['customer']) AND customer_id = public.my_customer_id());

CREATE POLICY "Driver select assigned bookings"
  ON public.bookings FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['driver']) AND public.driver_owns_booking(id));

CREATE POLICY "Driver update assigned booking status"
  ON public.bookings FOR UPDATE TO authenticated
  USING (public.has_any_role(ARRAY['driver']) AND public.driver_owns_booking(id))
  WITH CHECK (public.has_any_role(ARRAY['driver']) AND public.driver_owns_booking(id));

CREATE POLICY "Vendor select own bookings"
  ON public.bookings FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['vendor']) AND public.vendor_owns_booking(id));

-- fleet_assignments: Driver reads own; Vendor reads own fleet assignments
CREATE POLICY "Driver select own assignments"
  ON public.fleet_assignments FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['driver']) AND driver_id = public.my_driver_id());

CREATE POLICY "Vendor select own assignments"
  ON public.fleet_assignments FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['vendor'])
    AND EXISTS (
      SELECT 1 FROM public.actual_fleet af
      WHERE af.id = fleet_assignments.fleet_id
        AND af.vendor_id = public.my_vendor_id()
    )
  );

-- invoices, payments, customer_documents: Customer reads own only
CREATE POLICY "Customer select own invoices"
  ON public.invoices FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['customer']) AND customer_id = public.my_customer_id());

CREATE POLICY "Customer select own payments"
  ON public.payments FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['customer'])
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = payments.booking_id
        AND b.customer_id = public.my_customer_id()
    )
  );

CREATE POLICY "Customer select own documents"
  ON public.customer_documents FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['customer']) AND customer_id = public.my_customer_id());

-- driver_payouts & driver_documents: Driver reads own only
CREATE POLICY "Driver select own payouts"
  ON public.driver_payouts FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['driver']) AND driver_id = public.my_driver_id());

CREATE POLICY "Driver select own documents"
  ON public.driver_documents FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['driver']) AND driver_id = public.my_driver_id());

-- vendor_payouts & vehicle_documents: Vendor reads own only
CREATE POLICY "Vendor select own payouts"
  ON public.vendor_payouts FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['vendor']) AND vendor_id = public.my_vendor_id());

CREATE POLICY "Vendor select own vehicle documents"
  ON public.vehicle_documents FOR SELECT TO authenticated
  USING (
    public.has_any_role(ARRAY['vendor'])
    AND EXISTS (
      SELECT 1 FROM public.actual_fleet af
      WHERE af.id = vehicle_documents.fleet_id
        AND af.vendor_id = public.my_vendor_id()
    )
  );

-- 7. EXPLICIT ROLE GRANTS FOR booking_feedback
REVOKE ALL ON public.booking_feedback FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.booking_feedback TO authenticated;
GRANT ALL ON public.booking_feedback TO service_role;

COMMIT;
