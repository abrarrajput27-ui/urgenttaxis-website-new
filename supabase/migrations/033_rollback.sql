-- Rollback for Migration 033: Central Fare Engine Configuration
-- WARNING: Executing this rollback drops ONLY the 4 new central fare tables, index, and RPC
-- introduced by 033_central_fare_config.sql. Any central fare configurations, drafts,
-- low-demand registry overrides, festival calendar entries, and pricing audit logs stored
-- in these tables will be permanently removed.
-- Existing business tables (bookings, quotations, invoices, payments, fare_snapshots, etc.)
-- are NOT touched or modified.

DROP FUNCTION IF EXISTS public.publish_central_fare_config(text, jsonb, text, text, text);

DROP INDEX IF EXISTS public.idx_fare_configurations_single_active;

DROP TABLE IF EXISTS public.pricing_audit_history;
DROP TABLE IF EXISTS public.festival_calendar;
DROP TABLE IF EXISTS public.low_demand_destinations;
DROP TABLE IF EXISTS public.fare_configurations;
