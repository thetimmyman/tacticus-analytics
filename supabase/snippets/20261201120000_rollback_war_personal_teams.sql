-- target-db: general
-- Rollback for 20261201120000_war_personal_teams.sql: removes the personal
-- teams table (and with it every member's saved teams and defence line), the
-- reorder function, the trigger function and the ledger row. Revert the
-- migration on main too, or the ledger check reports it as unapplied. Take a
-- table backup first if any member data should be kept.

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

DROP FUNCTION IF EXISTS public.set_war_personal_defence_line(uuid[]);
DROP TABLE IF EXISTS public.war_personal_teams;
DROP FUNCTION IF EXISTS public.war_personal_teams_guard();

DELETE FROM supabase_migrations.schema_migrations
 WHERE version = '20261201120000';

NOTIFY pgrst, 'reload schema';

COMMIT;
