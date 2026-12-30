-- Additive Migration (Local Reference Only — NOT applied to production without explicit approval)
-- Persistent Booking Activity Timeline for exact UTC timestamps displayed in Asia/Kolkata

CREATE TABLE IF NOT EXISTS public.booking_activity_timeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  booking_reference TEXT NOT NULL,
  event_type TEXT NOT NULL,
  label TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_by TEXT NOT NULL,
  changed_by_role TEXT NOT NULL DEFAULT 'Admin',
  source TEXT NOT NULL CHECK (source IN ('manual', 'automatic', 'api')),
  driver_name TEXT,
  driver_phone TEXT,
  vehicle_reg TEXT,
  vehicle_model TEXT,
  remarks TEXT,
  dedupe_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_timeline_booking_time
  ON public.booking_activity_timeline (booking_id, occurred_at ASC);

CREATE INDEX IF NOT EXISTS idx_booking_timeline_dedupe
  ON public.booking_activity_timeline (booking_id, event_type, dedupe_key);
