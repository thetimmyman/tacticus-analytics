-- Stop the season recap job and restore the previous application first.
-- This drops the record of which recaps were sent: applying the migration again
-- within 48 hours of a season end can post that season's recap a second time.
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Season recap posts require the General database';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.claim_season_recap_post();
DROP TABLE IF EXISTS public.season_recap_posts;
DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261226150000' AND name = 'season_recap_posts';

NOTIFY pgrst, 'reload schema';
COMMIT;
