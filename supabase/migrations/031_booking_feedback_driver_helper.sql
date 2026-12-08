-- ============================================================================
-- 031_booking_feedback_driver_helper.sql (DRAFT — DO NOT EXECUTE WITHOUT APPROVAL)
-- Fixes Customer feedback INSERT when driver_id is provided, without exposing
-- public.fleet_assignments to the customer role.
-- Dependencies: 030_phase5_portals_and_feedback.sql
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.customer_booking_matches_driver(
  p_booking_id UUID,
  p_driver_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.id = p_booking_id
      AND b.customer_id = public.my_customer_id()
      AND b.status = 'completed'
  )
  AND (
    p_driver_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.fleet_assignments fa
      WHERE fa.booking_id = p_booking_id
        AND fa.driver_id = p_driver_id
    )
  );
$$;

REVOKE ALL ON FUNCTION public.customer_booking_matches_driver(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_booking_matches_driver(UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS "Customer insert own completed booking_feedback" ON public.booking_feedback;
CREATE POLICY "Customer insert own completed booking_feedback"
  ON public.booking_feedback FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['customer'])
    AND customer_id = public.my_customer_id()
    AND public.customer_booking_matches_driver(booking_id, driver_id)
  );

COMMIT;
