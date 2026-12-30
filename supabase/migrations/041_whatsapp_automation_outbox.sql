-- Additive Migration (Local Reference Only — NOT applied to production without explicit approval)
-- Persistent Meta WhatsApp Cloud API Outbox, Template Registry & Opt-In Tracking

CREATE TABLE IF NOT EXISTS public.whatsapp_opt_ins (
  phone TEXT PRIMARY KEY,
  recipient_role TEXT NOT NULL CHECK (recipient_role IN ('customer', 'driver')),
  opted_in BOOLEAN NOT NULL DEFAULT true,
  source TEXT,
  reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  recipient_role TEXT NOT NULL CHECK (recipient_role IN ('customer', 'driver')),
  recipient_phone TEXT NOT NULL,
  template_name TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  document_url TEXT,
  document_filename TEXT,
  mode TEXT NOT NULL CHECK (mode IN ('meta_cloud_api', 'manual_fallback')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'queued', 'accepted', 'sent', 'delivered', 'read', 'failed', 'rejected', 'manual_send_required')),
  provider_message_id TEXT,
  attempt_count INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  failure_reason TEXT,
  webhook_updated_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wa_outbox_booking ON public.whatsapp_outbox (booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_outbox_provider_msg ON public.whatsapp_outbox (provider_message_id);
CREATE INDEX IF NOT EXISTS idx_wa_outbox_retry ON public.whatsapp_outbox (status, next_retry_at);
