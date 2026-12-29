-- target-db: general
-- Rollback: supabase/rollback/20261229143000_season_end_reminders.rollback.sql
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Wrong database for season end reminders';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';
-- Restore the old application first. Back up settings and claims before rollback.
DROP FUNCTION public.claim_season_end_reminder();
DROP TABLE public.season_end_reminders;
DELETE FROM public.webhook_config WHERE webhook_type = 'season_end';
ALTER TABLE public.webhook_config DROP COLUMN reminder_minutes, DROP COLUMN reminder_role_id;
DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261229143000' AND name = 'season_end_reminders';
NOTIFY pgrst, 'reload schema';
COMMIT;
