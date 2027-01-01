-- Leaderboards: count each guild's veterans (members seen in all of its last
-- few seasons) without reading the guild's whole battle history.
-- target-db: general
-- Rollback: supabase/rollback/20261231070000_veteran_counts.rollback.sql
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Veteran counts require the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE OR REPLACE FUNCTION public.get_veteran_counts_by_guild(
  p_guild_codes text[], p_season_count integer DEFAULT 5
)
RETURNS TABLE(guild_code text, veteran_count integer)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  -- Step from each guild's newest season to the one before it, by index.
  WITH RECURSIVE played AS (
    SELECT gc AS guild, 1 AS step,
      (SELECT max(d.season_num) FROM "EOT_GR_data" d WHERE d."Guild" = gc) AS season
    FROM unnest(p_guild_codes) AS gc
    UNION ALL
    SELECT p.guild, p.step + 1,
      (SELECT max(d.season_num) FROM "EOT_GR_data" d
       WHERE d."Guild" = p.guild AND d.season_num < p.season)
    FROM played p
    WHERE p.season IS NOT NULL AND p.step < coalesce(p_season_count, 5)
  ),
  recent AS (
    SELECT p.guild, array_agg(DISTINCT p.season ORDER BY p.season DESC)::text[] AS seasons
    FROM played p
    WHERE p.season IS NOT NULL
    GROUP BY p.guild
    HAVING count(DISTINCT p.season) = coalesce(p_season_count, 5)
  ),
  -- A veteran played in every one of these seasons, so the newest season's
  -- names are the only candidates. Look each one up in the older seasons.
  veterans AS (
    SELECT r.guild, count(*)::integer AS total
    FROM recent r
    CROSS JOIN LATERAL (
      SELECT DISTINCT coalesce(d."displayName", 'Unknown') AS name
      FROM "EOT_GR_data" d
      WHERE d."Guild" = r.guild AND d."Season" = r.seasons[1]
    ) newest
    WHERE NOT EXISTS (
      SELECT 1 FROM unnest(r.seasons[2:]) AS older(season)
      WHERE NOT EXISTS (
        -- OFFSET 0 keeps this one lookup per season. Without it the planner
        -- reads everything the player ever did in the guild.
        SELECT 1 FROM "EOT_GR_data" d
        WHERE d."displayName" = newest.name AND d."Guild" = r.guild AND d."Season" = older.season
        OFFSET 0
      ) AND NOT (newest.name = 'Unknown' AND EXISTS (
        SELECT 1 FROM "EOT_GR_data" d
        WHERE d."displayName" IS NULL AND d."Guild" = r.guild AND d."Season" = older.season
      ))
    )
    GROUP BY r.guild
  )
  SELECT gc, coalesce(v.total, 0)
  FROM unnest(p_guild_codes) AS gc
  LEFT JOIN veterans v ON v.guild = gc;
$function$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261231070000', 'veteran_counts')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
