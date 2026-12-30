-- Additive Migration (Local Reference Only — NOT applied to production without explicit approval)
-- Persistent Admin Web Push Subscriptions & 6-Hour Assignment Alarm Scheduler Logs

CREATE TABLE IF NOT EXISTS public.admin_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  user_email TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  device_label TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_push_subs_user_active
  ON public.admin_push_subscriptions (user_id, is_active);

CREATE TABLE IF NOT EXISTS public.booking_alarm_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  booking_reference TEXT NOT NULL,
  alarm_window_key TEXT NOT NULL UNIQUE,
  pickup_datetime TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL,
  subscription_count INT NOT NULL DEFAULT 0,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_alarm_logs_booking_time
  ON public.booking_alarm_logs (booking_id, triggered_at DESC);

-- Access control: restrict both tables to service_role only (server-side APIs)
ALTER TABLE public.admin_push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_alarm_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all_push_subs" ON public.admin_push_subscriptions;
CREATE POLICY "service_role_all_push_subs"
  ON public.admin_push_subscriptions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_alarm_logs" ON public.booking_alarm_logs;
CREATE POLICY "service_role_all_alarm_logs"
  ON public.booking_alarm_logs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
