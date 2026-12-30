-- Puts the five-season veteran count back into the snapshot refresh.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Guild snapshot veteran probes require the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $rewrite$
DECLARE
  v_definition text := pg_catalog.pg_get_functiondef(
    'public.refresh_public_guild_snapshots()'::regprocedure);
  form record;
BEGIN
  FOR form IN VALUES
    (1, $from$  veteran_stats AS (
    SELECT guild_code, veteran_count
    FROM public.guild_veteran_counts(v_season_int)
  ),
$from$, $to$  veteran_stats AS (
    SELECT
      d."Guild" as guild_code,
      COUNT(DISTINCT d."displayName") as veteran_count
    FROM (
      SELECT
        "Guild",
        "displayName",
        COUNT(DISTINCT season_num) as season_count
      FROM "EOT_GR_data"
      WHERE season_num BETWEEN v_season_int - 4 AND v_season_int
        AND "damageType" = 'Battle'
        AND "damageDealt" > 0
      GROUP BY "Guild", "displayName"
      HAVING COUNT(DISTINCT season_num) >= 5
    ) d
    GROUP BY d."Guild"
  ),
$to$),
    (2, $from$  veteran_stats AS (
    SELECT guild_code, veteran_count
    FROM public.guild_veteran_counts(v_season)
  ),
$from$, $to$  veteran_stats AS (
    SELECT history."Guild" AS guild_code,
           COUNT(*) AS veteran_count
      FROM (
        SELECT d."Guild", d."displayName"
          FROM public."EOT_GR_data" d
         WHERE d.season_num BETWEEN v_season - 4 AND v_season
           AND d."damageType" = 'Battle'
           AND d."damageDealt" > 0
         GROUP BY d."Guild", d."displayName"
        HAVING COUNT(DISTINCT d.season_num) >= 5
      ) history
     GROUP BY history."Guild"
  ),
$to$)
  LOOP
    IF strpos(v_definition, form.column2) > 0 THEN
      EXECUTE replace(v_definition, form.column2, form.column3);
      RETURN;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'The veteran count in refresh_public_guild_snapshots() is not the probing form';
END;
$rewrite$;

DROP FUNCTION public.guild_veteran_counts(integer);

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261230040000' AND name = 'guild_snapshot_veteran_probes';

NOTIFY pgrst, 'reload schema';
COMMIT;
