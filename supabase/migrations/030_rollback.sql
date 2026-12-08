-- ============================================================================
-- 030_rollback.sql (DRAFT — DO NOT EXECUTE WITHOUT APPROVAL)
-- Safe rollback for 030_phase5_portals_and_feedback.sql
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_enforce_driver_booking_transition ON public.bookings;
DROP FUNCTION IF EXISTS public.enforce_driver_booking_transition();

DROP POLICY IF EXISTS "Vendor select own vehicle documents" ON public.vehicle_documents;
DROP POLICY IF EXISTS "Vendor select own payouts" ON public.vendor_payouts;
DROP POLICY IF EXISTS "Driver select own documents" ON public.driver_documents;
DROP POLICY IF EXISTS "Driver select own payouts" ON public.driver_payouts;
DROP POLICY IF EXISTS "Customer select own documents" ON public.customer_documents;
DROP POLICY IF EXISTS "Customer select own payments" ON public.payments;
DROP POLICY IF EXISTS "Customer select own invoices" ON public.invoices;
DROP POLICY IF EXISTS "Vendor select own assignments" ON public.fleet_assignments;
DROP POLICY IF EXISTS "Driver select own assignments" ON public.fleet_assignments;
DROP POLICY IF EXISTS "Vendor select own bookings" ON public.bookings;
DROP POLICY IF EXISTS "Driver update assigned booking status" ON public.bookings;
DROP POLICY IF EXISTS "Driver select assigned bookings" ON public.bookings;
DROP POLICY IF EXISTS "Customer select own bookings" ON public.bookings;
DROP POLICY IF EXISTS "Driver select assigned fleet" ON public.actual_fleet;
DROP POLICY IF EXISTS "Vendor select own fleet" ON public.actual_fleet;
DROP POLICY IF EXISTS "Vendor select own profile" ON public.vendors;
DROP POLICY IF EXISTS "Vendor select own drivers" ON public.drivers;
DROP POLICY IF EXISTS "Driver select own profile" ON public.drivers;
DROP POLICY IF EXISTS "Customer select own profile" ON public.customers;

DROP TABLE IF EXISTS public.booking_feedback CASCADE;

DROP FUNCTION IF EXISTS public.driver_assigned_fleet(UUID);
DROP FUNCTION IF EXISTS public.vendor_owns_booking(UUID);
DROP FUNCTION IF EXISTS public.driver_owns_booking(UUID);
DROP FUNCTION IF EXISTS public.my_vendor_id();
DROP FUNCTION IF EXISTS public.my_driver_id();
DROP FUNCTION IF EXISTS public.my_customer_id();

DROP INDEX IF EXISTS uq_vendors_user_id;
DROP INDEX IF EXISTS uq_drivers_user_id;
DROP INDEX IF EXISTS uq_customers_user_id;

ALTER TABLE public.vendors DROP COLUMN IF EXISTS user_id;
ALTER TABLE public.drivers DROP COLUMN IF EXISTS user_id;
ALTER TABLE public.customers DROP COLUMN IF EXISTS user_id;

DELETE FROM public.roles WHERE role_code IN ('customer', 'driver', 'vendor')
  AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.role_id = roles.id);

COMMIT;
