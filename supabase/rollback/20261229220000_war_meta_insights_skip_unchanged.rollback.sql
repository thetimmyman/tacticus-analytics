-- Restores the refresh that rebuilds every hour. The function goes first: it
-- writes the column.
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

CREATE OR REPLACE FUNCTION public.refresh_war_meta_insights()
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET statement_timeout = '10min'
AS $fn$
DECLARE
  result jsonb;
BEGIN
  -- One refresh at a time; a second caller waits for the first to finish.
  PERFORM pg_advisory_xact_lock(hashtext('refresh_war_meta_insights'));

  CREATE TEMP TABLE war_meta_battles ON COMMIT DROP AS
  WITH lo AS (SELECT max(war_season) - 3 AS season FROM public.guild_war_matches),
  b AS (
    SELECT DISTINCT ON (coalesce(b.event_id::text, b.id::text))
      m.war_season AS season,
      coalesce(m.battlefield_level, 0) AS lvl,
      EXISTS (
        SELECT 1 FROM jsonb_array_elements(b.defender_units_json) u
        WHERE coalesce((u->>'remainingHPAfter')::numeric, 0) > 0
      ) AS held,
      array(SELECT u->>'unitId' FROM jsonb_array_elements(b.attacker_units_json) u) AS atk,
      array(SELECT u->>'unitId' FROM jsonb_array_elements(b.defender_units_json) u) AS def,
      nullif(b.battle_summary->'attacker'->'machineOfWar'->>'unitId', '') AS am,
      nullif(b.battle_summary->'defender'->'machineOfWar'->>'unitId', '') AS dm
    FROM public.guild_war_battles b
    JOIN public.guild_war_matches m
      ON m.war_id = b.war_id AND m.guild_code = b.guild_code
    WHERE b.attempt_result IN ('win', 'loss')
      AND m.war_season >= (SELECT season FROM lo)
      AND jsonb_typeof(b.attacker_units_json) = 'array'
      AND jsonb_typeof(b.defender_units_json) = 'array'
      AND b.defender_units_json::text NOT LIKE '%Npc%'
  )
  SELECT season, lvl, held, am, dm,
         public.war_meta_team_type(atk) AS aa,
         public.war_meta_team_type(def) AS da
  FROM b
  WHERE cardinality(atk) = 5 AND cardinality(def) = 5;

  SELECT jsonb_build_object(
    'version', 2,
    'generatedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'seasons', coalesce((SELECT jsonb_agg(DISTINCT season ORDER BY season) FROM war_meta_battles), '[]'::jsonb),
    'battles', (SELECT count(*) FROM war_meta_battles),
    'attackMow', coalesce((
      SELECT jsonb_object_agg(k1, inner_obj) FROM (
        SELECT aa AS k1, jsonb_object_agg(am, jsonb_build_array(w, n)) AS inner_obj FROM (
          SELECT aa, am, count(*) FILTER (WHERE NOT held) AS w, count(*) AS n
          FROM war_meta_battles WHERE aa IS NOT NULL AND am IS NOT NULL
          GROUP BY aa, am HAVING count(*) >= 150) c
        GROUP BY aa) g), '{}'::jsonb),
    'defenceMow', coalesce((
      SELECT jsonb_object_agg(k1, inner_obj) FROM (
        SELECT da AS k1, jsonb_object_agg(dm, jsonb_build_array(w, n)) AS inner_obj FROM (
          SELECT da, dm, count(*) FILTER (WHERE held) AS w, count(*) AS n
          FROM war_meta_battles WHERE da IS NOT NULL AND dm IS NOT NULL
          GROUP BY da, dm HAVING count(*) >= 150) c
        GROUP BY da) g), '{}'::jsonb),
    'matchups', coalesce((
      SELECT jsonb_object_agg(k1, inner_obj) FROM (
        SELECT aa AS k1, jsonb_object_agg(da, jsonb_build_array(w, n)) AS inner_obj FROM (
          SELECT aa, da, count(*) FILTER (WHERE NOT held) AS w, count(*) AS n
          FROM war_meta_battles WHERE aa IS NOT NULL AND da IS NOT NULL
          GROUP BY aa, da HAVING count(*) >= 60) c
        GROUP BY aa) g), '{}'::jsonb),
    'levelHolds', coalesce((
      SELECT jsonb_object_agg(k1, inner_obj) FROM (
        SELECT da AS k1, jsonb_object_agg(lvl::text, jsonb_build_array(w, n)) AS inner_obj FROM (
          SELECT da, lvl, count(*) FILTER (WHERE held) AS w, count(*) AS n
          FROM war_meta_battles WHERE da IS NOT NULL AND lvl > 0
          GROUP BY da, lvl HAVING count(*) >= 100) c
        GROUP BY da) g), '{}'::jsonb)
  ) INTO result;

  INSERT INTO public.war_meta_insights (id, snapshot, refreshed_at)
  VALUES (1, result, now())
  ON CONFLICT (id) DO UPDATE
    SET snapshot = EXCLUDED.snapshot, refreshed_at = EXCLUDED.refreshed_at;

  DROP TABLE war_meta_battles;
END;
$fn$;

ALTER TABLE public.war_meta_insights DROP COLUMN IF EXISTS inputs;
DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261229220000';

NOTIFY pgrst, 'reload schema';

COMMIT;
