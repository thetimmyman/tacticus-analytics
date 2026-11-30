-- target-db: general
-- War Room meta counts (team type x MoW / matchup / level), rebuilt hourly by
-- pg_cron as postgres because battle rows are guild-scoped and the aggregate is
-- too slow per request. Counts only; members read, no app role can refresh.
-- Rollback: unschedule refresh-war-meta-insights, deploy the previous image,
-- drop refresh_war_meta_insights(), war_meta_insights, war_meta_team_type().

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

-- Guild-war team type for a five-hero line-up (MoW excluded). These rules are
-- mirrored by classifyTeamType() in app/lib/war/meta-insights/team-type.ts,
-- which labels the guild's own teams; a test keeps the two in step.
CREATE OR REPLACE FUNCTION public.war_meta_team_type(units text[])
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, public
AS $fn$
  WITH s AS (SELECT array(SELECT DISTINCT unnest(units)) AS u),
  c AS (
    SELECT u,
      cardinality(array(SELECT unnest(u) INTERSECT SELECT unnest(ARRAY['adeptCelestine','tauCrisis','genesPrimus','bloodMephiston','genesKelermorph']))) AS crimj,
      cardinality(array(SELECT unnest(u) INTERSECT SELECT unnest(ARRAY['astarLysander','bloodTerminator','darkaTerminator','spaceRockfist','worldTerminator','blackTerminator']))) AS term,
      cardinality(array(SELECT unnest(u) INTERSECT SELECT unnest(ARRAY['thousInfernalMaster','blackPossession','thousAhriman','thousTzaangor']))) AS psy,
      cardinality(array(SELECT unnest(u) INTERSECT SELECT unnest(ARRAY['orksWarboss','worldKharn','spaceBlackmane','custoBladeChampion','custoTrajann','custoVexilusPraetor','bloodDante','tauAunShi']))) AS melee,
      cardinality(array(SELECT unnest(u) INTERSECT SELECT unnest(ARRAY['admecMarshall','admecManipulus','admecRuststalker','necroSpyder','admecDominus','necroOverlord','necroChronomancer']))) AS mech,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'genes%') AS genes,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'blood%') AS blood,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'tyran%') AS tyran,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'orks%') AS orks,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'darka%') AS darka,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'custo%') AS custo,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'tau%') AS tau,
      (SELECT count(*) FROM unnest(u) x WHERE x LIKE 'astra%') AS astra,
      u @> ARRAY['deathBlightlord','deathRotbone'] AS dg
    FROM s)
  SELECT CASE
    WHEN 'templNpc1Initiate' = ANY(u) THEN NULL
    WHEN crimj >= 4 THEN 'CRIMJ'
    WHEN NOT dg AND (u @> ARRAY['deathTyphus','thousTerminator'] OR u @> ARRAY['deathTyphus','spaceStormcaller']) THEN 'Psy bomb'
    WHEN dg THEN 'Death Guard'
    WHEN genes >= 3 THEN 'GSC'
    WHEN term >= 3 THEN 'Terminators'
    WHEN psy >= 2 THEN 'Psykers'
    WHEN blood >= 3 THEN 'Blood Angels'
    WHEN tyran >= 3 THEN 'Tyranids'
    WHEN orks >= 3 THEN 'Orks'
    WHEN mech >= 2 THEN 'Mech'
    WHEN 'ultraTitus' = ANY(u) AND ('ultraApothecary' = ANY(u) OR 'ultraCalgar' = ANY(u)) THEN 'Titus wall'
    WHEN darka >= 2 OR u @> ARRAY['astraDreir','darkaTerminator'] THEN 'Dark Angels'
    WHEN custo >= 2 THEN 'Custodes'
    WHEN melee >= 2 THEN 'Kharn / Howl'
    WHEN u @> ARRAY['tauCrisis','ultraCalgar'] OR tau >= 3 THEN 'T''au'
    WHEN 'adeptHospitaller' = ANY(u) OR astra >= 2 THEN 'Imperial summons'
    WHEN crimj >= 3 THEN 'CRIMJ'
  END FROM c
$fn$;

COMMENT ON FUNCTION public.war_meta_team_type(text[]) IS
  'War Room meta insights: team type of a hero line-up; NULL for unknown mixes and NPC line-ups.';

-- One row: the aggregate counts the War Room reads. Counts only, grouped by
-- team type, MoW and battlefield level; no player, guild or war identifiers.
CREATE TABLE IF NOT EXISTS public.war_meta_insights (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  snapshot jsonb NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.war_meta_insights IS
  'War Room meta insights: clear/hold counts per team type, MoW, matchup and battlefield level over the latest four war seasons. Rebuilt hourly by refresh_war_meta_insights().';

ALTER TABLE public.war_meta_insights ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS war_meta_insights_read ON public.war_meta_insights;
CREATE POLICY war_meta_insights_read ON public.war_meta_insights
  FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.war_meta_insights FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.war_meta_insights TO authenticated;
GRANT ALL ON public.war_meta_insights TO service_role;

-- Rebuild the row from recorded battles. Same counting as the infographic:
-- PvP battles only (NPC defences skipped), five heroes a side, one row per
-- event, "held" when any defender unit had HP left after the fight.
-- Minimum sample per cell: 150 for MoW, 60 for matchups, 100 for levels.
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
COMMENT ON FUNCTION public.refresh_war_meta_insights() IS
  'Rebuilds public.war_meta_insights from guild_war_battles. Run by pg_cron as postgres; no other role may execute it.';

-- Only the scheduler (postgres) runs either function.
REVOKE ALL ON FUNCTION public.refresh_war_meta_insights() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.war_meta_team_type(text[]) FROM PUBLIC, anon, authenticated, service_role;

-- Hourly at :11. Guarded: the replay lane has no pg_cron. cron.schedule with a
-- job name updates an existing job in place.
DO $schedule$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron is not installed on % -- refresh-war-meta-insights not scheduled', current_database();
    RETURN;
  END IF;
  EXECUTE $sql$
    SELECT cron.schedule(
      'refresh-war-meta-insights',
      '11 * * * *',
      'SELECT public.refresh_war_meta_insights();')
  $sql$;
END;
$schedule$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130150000', 'war_meta_insights')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
