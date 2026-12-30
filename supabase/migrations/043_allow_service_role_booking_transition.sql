-- Allow backend service_role and direct DB admin sessions through the driver-only
-- booking status transition guard while keeping strict driver restrictions intact.
CREATE OR REPLACE FUNCTION public.enforce_driver_booking_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Trusted server-side service_role and direct Postgres admin sessions
  IF current_setting('role', true) = 'service_role'
     OR current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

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
    IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
      RAISE EXCEPTION 'Forbidden: drivers cannot modify booking terms or payment status';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid driver status transition from % to %', OLD.status, NEW.status;
END;
$$;
