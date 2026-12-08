-- ============================================================================
-- 031_rollback.sql (DRAFT — DO NOT EXECUTE WITHOUT APPROVAL)
-- Restores the 030 booking_feedback INSERT policy and drops helper function.
-- ============================================================================

BEGIN;

DROP POLICY IF EXISTS "Customer insert own completed booking_feedback" ON public.booking_feedback;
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

DROP FUNCTION IF EXISTS public.customer_booking_matches_driver(UUID, UUID);

COMMIT;
