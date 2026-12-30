-- target-db: general
-- Rollback: supabase/rollback/20261230040000_guild_snapshot_veteran_probes.rollback.sql
-- Counting veterans read five seasons of battles. A veteran fought in all five,
-- so only this season's players can qualify: probe the four earlier seasons.
-- Deployed and replayed bodies differ elsewhere, so only this part is replaced.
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

-- A raid season is stored as its plain number in "Season" text. Scalar
-- probes keep all three index columns in each lookup.
CREATE FUNCTION public.guild_veteran_counts(p_season integer)
RETURNS TABLE (guild_code text, veteran_count bigint)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public'
    ROWS 300
    AS $$
  SELECT c."Guild", count(c."displayName")
  FROM (
    SELECT DISTINCT "Guild", "displayName"
    FROM public."EOT_GR_data"
    WHERE season_num = p_season
      AND "damageType" = 'Battle'
      AND "damageDealt" > 0
  ) AS c
  WHERE NOT EXISTS (
    SELECT 1 FROM generate_series(p_season - 4, p_season - 1) AS prior(n)
    WHERE (
      SELECT 1 FROM public."EOT_GR_data" AS p
      WHERE p."displayName" = c."displayName" AND p."Guild" = c."Guild"
        AND p."Season" = prior.n::text
        AND p."damageType" = 'Battle' AND p."damageDealt" > 0
      LIMIT 1
    ) IS NULL
  )
  GROUP BY c."Guild";
$$;
REVOKE ALL ON FUNCTION public.guild_veteran_counts(integer)
  FROM PUBLIC, anon, authenticated, service_role;

DO $rewrite$
DECLARE
  v_definition text := pg_catalog.pg_get_functiondef(
    'public.refresh_public_guild_snapshots()'::regprocedure);
  form record;
BEGIN
  FOR form IN VALUES
    (1, $from$  veteran_stats AS (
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
$from$, $to$  veteran_stats AS (
    SELECT guild_code, veteran_count
    FROM public.guild_veteran_counts(v_season_int)
  ),
$to$),
    (2, $from$  veteran_stats AS (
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
$from$, $to$  veteran_stats AS (
    SELECT guild_code, veteran_count
    FROM public.guild_veteran_counts(v_season)
  ),
$to$)
  LOOP
    IF strpos(v_definition, form.column2) > 0 THEN
      EXECUTE replace(v_definition, form.column2, form.column3);
      RETURN;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'The veteran count in refresh_public_guild_snapshots() is not a known form';
END;
$rewrite$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230040000', 'guild_snapshot_veteran_probes')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
