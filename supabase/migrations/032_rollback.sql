-- ============================================================================
-- 032_rollback.sql (DRAFT — DO NOT EXECUTE WITHOUT APPROVAL)
-- Safe rollback for 032_visitor_intelligence_recovery.sql
-- ============================================================================

BEGIN;

DROP FUNCTION IF EXISTS public.claim_due_recovery_jobs(INT, INT);

DROP TABLE IF EXISTS public.recovery_logs CASCADE;
DROP TABLE IF EXISTS public.recovery_queue CASCADE;
DROP TABLE IF EXISTS public.recovery_campaigns CASCADE;
DROP TABLE IF EXISTS public.visitor_suppressions CASCADE;
DROP TABLE IF EXISTS public.visitor_consents CASCADE;
DROP TABLE IF EXISTS public.visitor_identities CASCADE;
DROP TABLE IF EXISTS public.visitor_events CASCADE;
DROP TABLE IF EXISTS public.visitor_sessions CASCADE;

DROP FUNCTION IF EXISTS public.vi_set_updated_at();

COMMIT;
