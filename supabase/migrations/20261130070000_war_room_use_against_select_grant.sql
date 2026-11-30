-- target-db: general
-- guild_war_meta_teams grants SELECT per column to authenticated (created_by is
-- withheld), so the new use_against column needs its own grant: the War Room
-- route reads with the user session and would otherwise get permission denied.
-- Rollback: REVOKE SELECT (use_against) ON public.guild_war_meta_teams FROM authenticated.

BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION
      'This migration targets the General database only; refusing to run on %',
      current_database();
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';

GRANT SELECT (use_against) ON public.guild_war_meta_teams TO authenticated;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130070000', 'war_room_use_against_select_grant')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
