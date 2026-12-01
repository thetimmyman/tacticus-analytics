-- target-db: general
-- Rollback for 20261201140000_season_start_claims.sql: removes the season
-- start claims table (and with it every claimed slot) and the ledger row.
-- Revert the migration on main too, or the ledger check reports it as
-- unapplied. Take a table backup first if any claims should be kept.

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

DROP TABLE IF EXISTS public.season_start_claims;

DELETE FROM supabase_migrations.schema_migrations
 WHERE version = '20261201140000';

NOTIFY pgrst, 'reload schema';

COMMIT;
