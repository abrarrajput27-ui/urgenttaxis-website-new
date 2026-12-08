-- Rollback script for 029_phase4_bi_branches_staff_commissions.sql
BEGIN;

DROP TABLE IF EXISTS public.reconciliation_reviews CASCADE;
DROP TABLE IF EXISTS public.commission_records CASCADE;
DROP TABLE IF EXISTS public.commission_rules CASCADE;
DROP TABLE IF EXISTS public.staff_salaries CASCADE;
DROP TABLE IF EXISTS public.staff_leaves CASCADE;
DROP TABLE IF EXISTS public.staff_profiles CASCADE;

ALTER TABLE public.expenses DROP COLUMN IF EXISTS branch_id;
ALTER TABLE public.actual_fleet DROP COLUMN IF EXISTS branch_id;
ALTER TABLE public.vendors DROP COLUMN IF EXISTS branch_id;
ALTER TABLE public.drivers DROP COLUMN IF EXISTS branch_id;
ALTER TABLE public.bookings DROP COLUMN IF EXISTS branch_id;

DROP TABLE IF EXISTS public.branches CASCADE;

COMMIT;
