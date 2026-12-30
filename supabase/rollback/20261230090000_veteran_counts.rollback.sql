-- Safe while the app is running: same results, slower.
BEGIN;
CREATE OR REPLACE FUNCTION public.get_veteran_counts_by_guild(p_guild_codes text[], p_season_count integer DEFAULT 5) RETURNS TABLE(guild_code text, veteran_count integer)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $_$
  WITH distinct_seasons_per_guild AS (
    SELECT DISTINCT
      "Guild" AS guild_code,
      "Season" AS season,
      ("Season")::int AS season_int
    FROM "EOT_GR_data"
    WHERE "Guild" = ANY(p_guild_codes)
      AND "Season" IS NOT NULL
      AND "Season" ~ '^\d+$'
  ),
  ranked AS (
    SELECT
      guild_code,
      season,
      row_number() OVER (PARTITION BY guild_code ORDER BY season_int DESC) AS rn
    FROM distinct_seasons_per_guild
  ),
  last_seasons_per_guild AS (
    SELECT guild_code, season
    FROM ranked
    WHERE rn <= greatest(coalesce(p_season_count, 5), 1)
  ),
  season_counts AS (
    SELECT guild_code, count(*)::int AS season_n
    FROM last_seasons_per_guild
    GROUP BY guild_code
  ),
  per_player_seasons AS (
    SELECT
      d."Guild" AS guild_code,
      coalesce(d."displayName", 'Unknown') AS display_name,
      count(DISTINCT d."Season") AS distinct_season_count
    FROM "EOT_GR_data" d
    JOIN last_seasons_per_guild ls
      ON ls.guild_code = d."Guild" AND ls.season = d."Season"
    WHERE d."Guild" = ANY(p_guild_codes)
    GROUP BY d."Guild", coalesce(d."displayName", 'Unknown')
  ),
  veterans AS (
    SELECT p.guild_code, count(*)::int AS veteran_count
    FROM per_player_seasons p
    JOIN season_counts sc ON sc.guild_code = p.guild_code
    WHERE sc.season_n = coalesce(p_season_count, 5)
      AND p.distinct_season_count = sc.season_n
    GROUP BY p.guild_code
  )
  SELECT
    gc::text AS guild_code,
    coalesce(v.veteran_count, 0)::integer AS veteran_count
  FROM unnest(p_guild_codes) AS gc
  LEFT JOIN veterans v ON v.guild_code = gc;
$_$;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261230090000';

NOTIFY pgrst, 'reload schema';
COMMIT;
