-- ============================================================================
-- 032_visitor_intelligence_recovery.sql (DRAFT — DO NOT EXECUTE WITHOUT APPROVAL)
-- Urgent Taxis CRM: First-Party Visitor Intelligence & Abandoned Booking Recovery
-- Dependencies: 001–031 (has_any_role, customers, bookings, enquiries,
--               customer_communications, user_profiles, vehicle_categories)
-- ============================================================================

BEGIN;

-- 0. HELPER TRIGGER FUNCTION FOR updated_at (L-01)
CREATE OR REPLACE FUNCTION public.vi_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 1. VISITOR SESSIONS (Anonymous first-party session state; zero fingerprinting)
CREATE TABLE IF NOT EXISTS public.visitor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token TEXT NOT NULL UNIQUE,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  landing_path TEXT,
  last_path TEXT,
  referrer_domain TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  device_type TEXT CHECK (device_type IN ('mobile', 'tablet', 'desktop', 'unknown')) DEFAULT 'unknown',
  interested_trip_type TEXT,
  interested_origin TEXT,
  interested_destination TEXT,
  interested_category_id UUID REFERENCES public.vehicle_categories(id) ON DELETE SET NULL,
  last_calculated_fare NUMERIC(12,2),
  booking_progress_stage TEXT NOT NULL DEFAULT 'browsing'
    CHECK (booking_progress_stage IN (
      'browsing', 'fare_calculated', 'vehicle_selected',
      'booking_started', 'lead_captured', 'checkout_started',
      'payment_completed', 'booking_completed'
    )),
  is_bot_suspected BOOLEAN NOT NULL DEFAULT false,
  linked_customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  converted_booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  converted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '90 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_visitor_sessions_last_seen ON public.visitor_sessions(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_stage ON public.visitor_sessions(booking_progress_stage);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_customer ON public.visitor_sessions(linked_customer_id) WHERE linked_customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_booking ON public.visitor_sessions(converted_booking_id) WHERE converted_booking_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_expires_at ON public.visitor_sessions(expires_at);

DROP TRIGGER IF EXISTS trg_visitor_sessions_updated_at ON public.visitor_sessions;
CREATE TRIGGER trg_visitor_sessions_updated_at
  BEFORE UPDATE ON public.visitor_sessions
  FOR EACH ROW EXECUTE FUNCTION public.vi_set_updated_at();

-- 2. VISITOR EVENTS (Idempotent first-party event log; PII-free metadata enforced)
CREATE TABLE IF NOT EXISTS public.visitor_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.visitor_sessions(id) ON DELETE CASCADE,
  event_idempotency_key TEXT NOT NULL,
  event_name TEXT NOT NULL CHECK (event_name IN (
    'page_view', 'route_view', 'fare_calculated', 'vehicle_selected',
    'booking_started', 'lead_captured', 'checkout_started',
    'payment_completed', 'booking_completed'
  )),
  page_path TEXT NOT NULL,
  route_slug TEXT,
  trip_type TEXT,
  origin_city TEXT,
  destination_city TEXT,
  vehicle_category_id UUID REFERENCES public.vehicle_categories(id) ON DELETE SET NULL,
  quoted_fare NUMERIC(12,2),
  -- M-04: Disallow storing contact/payment PII keys inside event metadata
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_visitor_events_session_idemp UNIQUE (session_id, event_idempotency_key),
  CONSTRAINT chk_event_metadata_no_pii CHECK (
    octet_length(metadata::text) <= 2048
    AND NOT (metadata ?| ARRAY['email', 'phone', 'mobile', 'card', 'card_number', 'cvv', 'password', 'token'])
  )
);

CREATE INDEX IF NOT EXISTS idx_visitor_events_session_time ON public.visitor_events(session_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_events_name_time ON public.visitor_events(event_name, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_events_route ON public.visitor_events(route_slug) WHERE route_slug IS NOT NULL;

-- 3. VISITOR IDENTITIES (Explicitly supplied identity only; linked to CRM customers)
CREATE TABLE IF NOT EXISTS public.visitor_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.visitor_sessions(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  capture_source TEXT NOT NULL CHECK (capture_source IN ('checkout_form', 'lead_form', 'quote_request', 'booking_completed')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_identity_contact CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_visitor_identities_session ON public.visitor_identities(session_id);
CREATE INDEX IF NOT EXISTS idx_visitor_identities_customer ON public.visitor_identities(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visitor_identities_phone ON public.visitor_identities(phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visitor_identities_email ON public.visitor_identities(email) WHERE email IS NOT NULL;

DROP TRIGGER IF EXISTS trg_visitor_identities_updated_at ON public.visitor_identities;
CREATE TRIGGER trg_visitor_identities_updated_at
  BEFORE UPDATE ON public.visitor_identities
  FOR EACH ROW EXECUTE FUNCTION public.vi_set_updated_at();

-- 4. VISITOR CONSENTS (Immutable consent history & timestamps per channel)
CREATE TABLE IF NOT EXISTS public.visitor_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES public.visitor_sessions(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('analytics', 'email_marketing', 'whatsapp_marketing', 'transactional')),
  consent_granted BOOLEAN NOT NULL,
  consent_source TEXT NOT NULL,
  policy_version TEXT NOT NULL DEFAULT 'v1.0',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_consent_owner CHECK (session_id IS NOT NULL OR customer_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_visitor_consents_customer_channel ON public.visitor_consents(customer_id, channel, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_consents_session_channel ON public.visitor_consents(session_id, channel, recorded_at DESC);

-- 5. VISITOR SUPPRESSIONS (Global opt-out / STOP / unsubscribe list; normalized)
CREATE TABLE IF NOT EXISTS public.visitor_suppressions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  contact_value TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('user_unsubscribe', 'whatsapp_stop', 'hard_bounce', 'spam_complaint', 'admin_manual')),
  suppressed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  CONSTRAINT uq_visitor_suppression_channel_contact UNIQUE (channel, contact_value),
  CONSTRAINT chk_suppression_normalized CHECK (contact_value = lower(btrim(contact_value)))
);

-- 6. RECOVERY CAMPAIGNS (Super Admin configurable sequence, IST quiet hours & dry-run guard)
CREATE TABLE IF NOT EXISTS public.recovery_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  execution_mode TEXT NOT NULL DEFAULT 'test_dry_run'
    CHECK (execution_mode IN ('test_dry_run', 'live')),
  inactivity_threshold_minutes INT NOT NULL DEFAULT 20 CHECK (inactivity_threshold_minutes >= 5),
  step_1_delay_minutes INT NOT NULL DEFAULT 30 CHECK (step_1_delay_minutes >= 5),
  step_2_delay_minutes INT NOT NULL DEFAULT 120 CHECK (step_2_delay_minutes >= 15),
  step_3_delay_minutes INT NOT NULL DEFAULT 1440 CHECK (step_3_delay_minutes >= 60),
  quiet_hours_start TIME NOT NULL DEFAULT '22:00:00',
  quiet_hours_end TIME NOT NULL DEFAULT '08:00:00',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  max_messages_per_session INT NOT NULL DEFAULT 3 CHECK (max_messages_per_session BETWEEN 1 AND 5),
  max_messages_per_customer_7d INT NOT NULL DEFAULT 4 CHECK (max_messages_per_customer_7d BETWEEN 1 AND 10),
  updated_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_recovery_step_order CHECK (
    step_1_delay_minutes < step_2_delay_minutes
    AND step_2_delay_minutes < step_3_delay_minutes
  )
);

DROP TRIGGER IF EXISTS trg_recovery_campaigns_updated_at ON public.recovery_campaigns;
CREATE TRIGGER trg_recovery_campaigns_updated_at
  BEFORE UPDATE ON public.recovery_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.vi_set_updated_at();

INSERT INTO public.recovery_campaigns (campaign_code, name, is_active, execution_mode)
VALUES ('ABANDONED_BOOKING_DEFAULT', 'Default Abandoned Cab Booking Recovery (30m / 2h / Next Day)', false, 'test_dry_run')
ON CONFLICT (campaign_code) DO NOTHING;

-- 7. RECOVERY QUEUE (Idempotent scheduled follow-ups with crash-recovery lease)
CREATE TABLE IF NOT EXISTS public.recovery_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.recovery_campaigns(id) ON DELETE RESTRICT,
  session_id UUID NOT NULL REFERENCES public.visitor_sessions(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  step_number SMALLINT NOT NULL CHECK (step_number IN (1, 2, 3)),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'sent', 'cancelled_converted', 'cancelled_unsubscribed', 'skipped_consent', 'failed')),
  idempotency_key TEXT NOT NULL UNIQUE,
  cancel_reason TEXT,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
  processing_started_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_recovery_queue_session_step_channel UNIQUE (session_id, step_number, channel)
);

CREATE INDEX IF NOT EXISTS idx_recovery_queue_due ON public.recovery_queue(status, scheduled_for) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_recovery_queue_stale ON public.recovery_queue(status, processing_started_at) WHERE status = 'processing';
CREATE INDEX IF NOT EXISTS idx_recovery_queue_session ON public.recovery_queue(session_id);

DROP TRIGGER IF EXISTS trg_recovery_queue_updated_at ON public.recovery_queue;
CREATE TRIGGER trg_recovery_queue_updated_at
  BEFORE UPDATE ON public.recovery_queue
  FOR EACH ROW EXECUTE FUNCTION public.vi_set_updated_at();

-- 8. RECOVERY LOGS (Provider delivery, click, and conversion attribution; links to customer_communications)
CREATE TABLE IF NOT EXISTS public.recovery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id UUID NOT NULL REFERENCES public.recovery_queue(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.visitor_sessions(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  communication_id UUID REFERENCES public.customer_communications(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  provider_name TEXT NOT NULL,
  provider_message_id TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'queued'
    CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'clicked', 'failed', 'converted')),
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  clicked_at TIMESTAMPTZ,
  converted_booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  attributed_revenue NUMERIC(12,2),
  error_detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recovery_logs_session ON public.recovery_logs(session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recovery_logs_provider_msg ON public.recovery_logs(provider_message_id) WHERE provider_message_id IS NOT NULL;

-- 9. ATOMIC JOB CLAIM & CRASH-RECOVERY RPC (H-02: service_role only)
CREATE OR REPLACE FUNCTION public.claim_due_recovery_jobs(
  p_limit INT DEFAULT 25,
  p_stale_minutes INT DEFAULT 15
)
RETURNS SETOF public.recovery_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_safe_limit INT := LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100);
  v_stale_interval INTERVAL := make_interval(mins => LEAST(GREATEST(COALESCE(p_stale_minutes, 15), 1), 120));
BEGIN
  -- Fail out any crashed jobs that exceeded max_attempts
  UPDATE public.recovery_queue
  SET status = 'failed',
      last_error = COALESCE(last_error, 'Exceeded max_attempts after stale processing lease'),
      processing_started_at = NULL
  WHERE status = 'processing'
    AND processing_started_at < now() - v_stale_interval
    AND attempts >= max_attempts;

  -- Atomically claim due queued jobs or reclaim stale processing leases
  RETURN QUERY
  WITH due AS (
    SELECT rq.id
    FROM public.recovery_queue rq
    WHERE (
      (rq.status = 'queued' AND rq.scheduled_for <= now())
      OR (rq.status = 'processing' AND rq.processing_started_at < now() - v_stale_interval AND rq.attempts < rq.max_attempts)
    )
    ORDER BY rq.scheduled_for ASC
    LIMIT v_safe_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.recovery_queue q
  SET status = 'processing',
      attempts = q.attempts + 1,
      processing_started_at = now()
  FROM due
  WHERE q.id = due.id
  RETURNING q.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_recovery_jobs(INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_recovery_jobs(INT, INT) TO service_role;

-- 10. ENABLE RLS (Admin-only access; zero public/anon/customer/driver/vendor reads)
ALTER TABLE public.visitor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_logs ENABLE ROW LEVEL SECURITY;

-- Idempotent Admin-only RLS policies (M-01)
DROP POLICY IF EXISTS "Admin read visitor_sessions" ON public.visitor_sessions;
CREATE POLICY "Admin read visitor_sessions" ON public.visitor_sessions
  FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager']));

DROP POLICY IF EXISTS "Admin read visitor_events" ON public.visitor_events;
CREATE POLICY "Admin read visitor_events" ON public.visitor_events
  FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager']));

DROP POLICY IF EXISTS "Admin read visitor_identities" ON public.visitor_identities;
CREATE POLICY "Admin read visitor_identities" ON public.visitor_identities
  FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager']));

DROP POLICY IF EXISTS "Admin read visitor_consents" ON public.visitor_consents;
CREATE POLICY "Admin read visitor_consents" ON public.visitor_consents
  FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager']));

DROP POLICY IF EXISTS "Admin manage visitor_suppressions" ON public.visitor_suppressions;
CREATE POLICY "Admin manage visitor_suppressions" ON public.visitor_suppressions
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']));

DROP POLICY IF EXISTS "Super Admin manage recovery_campaigns" ON public.recovery_campaigns;
CREATE POLICY "Super Admin manage recovery_campaigns" ON public.recovery_campaigns
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin']));

DROP POLICY IF EXISTS "Admin read recovery_campaigns" ON public.recovery_campaigns;
CREATE POLICY "Admin read recovery_campaigns" ON public.recovery_campaigns
  FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager']));

DROP POLICY IF EXISTS "Admin read recovery_queue" ON public.recovery_queue;
CREATE POLICY "Admin read recovery_queue" ON public.recovery_queue
  FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager']));

DROP POLICY IF EXISTS "Admin read recovery_logs" ON public.recovery_logs;
CREATE POLICY "Admin read recovery_logs" ON public.recovery_logs
  FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['super_admin', 'admin', 'booking_manager']));

-- 11. STRICT LEAST-PRIVILEGE GRANTS (C-01: never grant TRUNCATE to authenticated)
REVOKE ALL ON public.visitor_sessions, public.visitor_events, public.visitor_identities,
  public.visitor_consents, public.visitor_suppressions, public.recovery_campaigns,
  public.recovery_queue, public.recovery_logs FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.visitor_sessions, public.visitor_events, public.visitor_identities,
  public.visitor_consents, public.recovery_queue, public.recovery_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.visitor_suppressions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.recovery_campaigns TO authenticated;

GRANT ALL ON public.visitor_sessions, public.visitor_events, public.visitor_identities,
  public.visitor_consents, public.visitor_suppressions, public.recovery_campaigns,
  public.recovery_queue, public.recovery_logs TO service_role;

COMMIT;
