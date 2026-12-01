-- target-db: general
-- Rollback for 20261201130000_saved_custom_teams.sql: removes the saved custom
-- teams table (and with it every member's saved line-ups), the trigger
-- function and the ledger row. Revert the migration on main too, or the ledger
-- check reports it as unapplied. Take a table backup first if any member data
-- should be kept.

BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION
      'This rollback targets the General database only; refusing to run on %',
      current_database();
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';

DROP TABLE IF EXISTS public.saved_custom_teams;
DROP FUNCTION IF EXISTS public.saved_custom_teams_guard();

DELETE FROM supabase_migrations.schema_migrations
 WHERE version = '20261201130000';

NOTIFY pgrst, 'reload schema';

COMMIT;
