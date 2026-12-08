-- Migration 033: Central Fare Engine Configuration, Low-Demand Registry, Festival Calendar & Audit History
-- PREPARED LOCALLY ONLY — DO NOT APPLY TO PRODUCTION WITHOUT EXPLICIT OWNER APPROVAL.

CREATE TABLE IF NOT EXISTS public.fare_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('draft', 'approved', 'scheduled', 'active', 'archived')),
  effective_from timestamptz,
  effective_until timestamptz,
  config_json jsonb NOT NULL,
  created_by text,
  approved_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.low_demand_destinations (
  id text PRIMARY KEY,
  canonical_name text NOT NULL,
  state text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  classification text NOT NULL CHECK (classification IN ('STANDARD', 'LOW_DEMAND', 'REMOTE')),
  normal_percent numeric(5,2) NOT NULL DEFAULT 60,
  weekend_percent numeric(5,2) NOT NULL DEFAULT 80,
  festival_percent numeric(5,2) NOT NULL DEFAULT 85,
  festival_weekend_percent numeric(5,2) NOT NULL DEFAULT 95,
  outbound_applicable boolean NOT NULL DEFAULT true,
  return_applicable boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.festival_calendar (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  standard_percent numeric(5,2) NOT NULL DEFAULT 40,
  standard_weekend_percent numeric(5,2) NOT NULL DEFAULT 50,
  low_demand_percent numeric(5,2) NOT NULL DEFAULT 85,
  low_demand_weekend_percent numeric(5,2) NOT NULL DEFAULT 95,
  applicable_cities text[] NOT NULL DEFAULT '{}',
  priority integer NOT NULL DEFAULT 50,
  active boolean NOT NULL DEFAULT true,
  recurring_dec20_jan5 boolean NOT NULL DEFAULT false,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pricing_audit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  config_version text NOT NULL,
  action text NOT NULL,
  actor_email text NOT NULL,
  reason text,
  previous_version text,
  snapshot_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Ensure at most one active central fare configuration row can exist at any time
CREATE UNIQUE INDEX IF NOT EXISTS idx_fare_configurations_single_active
  ON public.fare_configurations (status)
  WHERE status = 'active';

-- Enable Row Level Security on all central fare tables
ALTER TABLE public.fare_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.low_demand_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.festival_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_audit_history ENABLE ROW LEVEL SECURITY;

-- Restrictive RLS policies: deny anon/authenticated access; allow only server-side service_role
DROP POLICY IF EXISTS fare_configurations_service_role_all ON public.fare_configurations;
CREATE POLICY fare_configurations_service_role_all
  ON public.fare_configurations
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS low_demand_destinations_service_role_all ON public.low_demand_destinations;
CREATE POLICY low_demand_destinations_service_role_all
  ON public.low_demand_destinations
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS festival_calendar_service_role_all ON public.festival_calendar;
CREATE POLICY festival_calendar_service_role_all
  ON public.festival_calendar
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS pricing_audit_history_service_role_all ON public.pricing_audit_history;
CREATE POLICY pricing_audit_history_service_role_all
  ON public.pricing_audit_history
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

REVOKE ALL ON TABLE public.fare_configurations, public.low_demand_destinations, public.festival_calendar, public.pricing_audit_history FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.fare_configurations, public.low_demand_destinations, public.festival_calendar, public.pricing_audit_history TO service_role;

-- Atomic publishing RPC: archives active config, inserts new active config, and records audit log in one transaction
CREATE OR REPLACE FUNCTION public.publish_central_fare_config(
  p_version text,
  p_config_json jsonb,
  p_actor_email text,
  p_reason text,
  p_previous_version text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.fare_configurations
  SET status = 'archived',
      updated_at = now()
  WHERE status = 'active';

  INSERT INTO public.fare_configurations (
    version,
    status,
    config_json,
    created_by,
    approved_by
  )
  VALUES (
    p_version,
    'active',
    p_config_json,
    p_actor_email,
    p_actor_email
  );

  INSERT INTO public.pricing_audit_history (
    config_version,
    action,
    actor_email,
    reason,
    previous_version,
    snapshot_json
  )
  VALUES (
    p_version,
    'APPROVE_PUBLISH',
    p_actor_email,
    p_reason,
    p_previous_version,
    p_config_json
  );
END;
$$;

REVOKE ALL ON FUNCTION public.publish_central_fare_config(text, jsonb, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_central_fare_config(text, jsonb, text, text, text) TO service_role;
