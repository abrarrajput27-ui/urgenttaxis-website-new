-- 034_youpi_payment_lifecycle.sql
-- Urgent Taxis Platform - Migration 034: YouPI-PG Payment Attempts, Webhooks, Reconciliation & Audit Logs
-- REVIEWABLE MIGRATION: Do NOT apply to production without database owner approval.

CREATE TABLE IF NOT EXISTS payment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  booking_reference VARCHAR(64) NOT NULL,
  provider VARCHAR(40) NOT NULL DEFAULT 'youpi_pg',
  gateway_payment_id VARCHAR(120) NOT NULL UNIQUE,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  payment_type VARCHAR(32) NOT NULL DEFAULT 'token',
  payment_method VARCHAR(32) NOT NULL DEFAULT 'MANUAL_UPI',
  expected_amount_paise BIGINT NOT NULL CHECK (expected_amount_paise > 0),
  received_amount_paise BIGINT DEFAULT 0 CHECK (received_amount_paise >= 0),
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  utr_number VARCHAR(64),
  gateway_status VARCHAR(40) NOT NULL DEFAULT 'INITIATED',
  reconciliation_status VARCHAR(40) NOT NULL DEFAULT 'pending',
  checkout_url TEXT,
  gateway_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id VARCHAR(160) NOT NULL UNIQUE,
  gateway_payment_id VARCHAR(120),
  booking_reference VARCHAR(64),
  event_type VARCHAR(48) NOT NULL,
  settlement_state VARCHAR(48),
  amount_paise BIGINT,
  currency VARCHAR(8),
  utr_number VARCHAR(64),
  signature_valid BOOLEAN NOT NULL DEFAULT false,
  processing_status VARCHAR(40) NOT NULL DEFAULT 'received',
  raw_payload JSONB NOT NULL,
  error_message TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS payment_reconciliation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID REFERENCES payment_attempts(id) ON DELETE RESTRICT,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  gateway_payment_id VARCHAR(120) UNIQUE,
  expected_amount_paise BIGINT NOT NULL CHECK (expected_amount_paise > 0),
  observed_amount_paise BIGINT DEFAULT 0,
  reconciled_amount_paise BIGINT DEFAULT 0,
  utr_number VARCHAR(64),
  verification_source VARCHAR(40) NOT NULL DEFAULT 'none', -- 'none' | 'observer_only' | 'bank_csv' | 'admin_manual_bank'
  reconciliation_status VARCHAR(40) NOT NULL DEFAULT 'pending', -- 'pending' | 'observed_only' | 'manual_review' | 'under_investigation' | 'reconciled' | 'rejected' | 'refunded'
  verified_by UUID,
  verified_by_role VARCHAR(40),
  verification_notes TEXT,
  refund_status VARCHAR(40) DEFAULT 'none',
  refund_reference VARCHAR(120),
  dispute_status VARCHAR(40) DEFAULT 'none',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID REFERENCES payment_attempts(id) ON DELETE SET NULL,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  gateway_payment_id VARCHAR(120),
  actor_id UUID,
  actor_role VARCHAR(48) NOT NULL,
  action VARCHAR(64) NOT NULL,
  previous_status VARCHAR(40),
  new_status VARCHAR(40),
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_booking ON payment_attempts(booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_ref ON payment_attempts(booking_reference);
CREATE INDEX IF NOT EXISTS idx_payment_webhook_gateway_id ON payment_webhook_events(gateway_payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_booking ON payment_reconciliation(booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_status ON payment_reconciliation(reconciliation_status);
CREATE INDEX IF NOT EXISTS idx_payment_audit_booking ON payment_audit_logs(booking_id);

-- Strict Row Level Security: deny anon & ordinary authenticated users; only service_role / authorized admin roles
ALTER TABLE payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_reconciliation ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access payment_attempts" ON payment_attempts;
CREATE POLICY "Service role full access payment_attempts" ON payment_attempts
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access payment_webhook_events" ON payment_webhook_events;
CREATE POLICY "Service role full access payment_webhook_events" ON payment_webhook_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access payment_reconciliation" ON payment_reconciliation;
CREATE POLICY "Service role full access payment_reconciliation" ON payment_reconciliation
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access payment_audit_logs" ON payment_audit_logs;
CREATE POLICY "Service role full access payment_audit_logs" ON payment_audit_logs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
