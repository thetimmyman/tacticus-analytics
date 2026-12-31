-- target-db: general
-- Roll back 20261230020000 first: it reads the marks dropped here.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'This migration requires the General database';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $order$
BEGIN
  IF to_regclass('public.cluster_boss_averages_state') IS NOT NULL THEN
    RAISE EXCEPTION 'Roll back 20261230020000 first';
  END IF;
END;
$order$;

CREATE OR REPLACE FUNCTION public._get_meta_atlas_aggregate_core(p_min_attacks integer DEFAULT 10, p_exclude_overkills boolean DEFAULT true, p_exclude_retreats boolean DEFAULT true, p_retreat_threshold integer DEFAULT 10000, p_seasons text[] DEFAULT NULL::text[])
 RETURNS TABLE(team_hash text, team_composition text, meta_team text, boss_type text, boss_unit_id text, sub_boss_name text, encounter_index integer, encounter_type text, rarity text, set_num integer, rarity_set text, season text, attack_count bigint, damage_max bigint, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, damage_stddev numeric, coef_variation numeric, damage_min bigint, distinct_players bigint, distinct_guilds bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- The broad wrapper is never allowed to reduce the server-side cell floor.
  v_min integer := GREATEST(COALESCE(p_min_attacks, 10), 10);
BEGIN
  RETURN QUERY
  WITH all_battles AS (
    SELECT
      d."heroDetails",
      d."machineOfWarDetails",
      d."type" AS parent_boss_type,
      d."unitId" AS d_boss_unit_id,
      COALESCE(d."encounterIndex", 0) AS enc_index,
      d."encounterType",
      d.rarity AS battle_rarity,
      d.set AS battle_set,
      d."Season" AS battle_season,
      d."damageDealt",
      d."remainingHp",
      NULLIF(BTRIM(d."userId"), '') AS player_id,
      NULLIF(BTRIM(d."Guild"), '') AS guild_id,
      public.generate_team_hash(d."heroDetails", d."machineOfWarDetails") AS t_hash,
      d."remainingHp" IS NOT NULL AND d."remainingHp" = 0 AS is_overkill
    FROM public."EOT_GR_data" AS d
    WHERE d."damageType" = 'Battle'
      AND d."heroDetails" IS NOT NULL
      AND d."heroDetails" NOT IN ('[]', '')
      AND d."type" IS NOT NULL
      AND d."type" <> ''
      AND (NOT p_exclude_retreats OR d."damageDealt" >= p_retreat_threshold)
      AND (p_seasons IS NULL OR d."Season" = ANY(p_seasons))
  ),
  group_baselines AS (
    SELECT
      b.t_hash,
      b.parent_boss_type,
      b.enc_index,
      b.battle_rarity,
      b.battle_set,
      b.battle_season,
      AVG(b."damageDealt")::numeric AS non_overkill_avg
    FROM all_battles AS b
    WHERE NOT b.is_overkill AND b.t_hash IS NOT NULL
    GROUP BY b.t_hash, b.parent_boss_type, b.enc_index, b.battle_rarity,
      b.battle_set, b.battle_season
  ),
  battle_data AS (
    SELECT b.*
    FROM all_battles AS b
    LEFT JOIN group_baselines AS g
      ON g.t_hash = b.t_hash
     AND g.parent_boss_type = b.parent_boss_type
     AND g.enc_index = b.enc_index
     AND g.battle_rarity = b.battle_rarity
     AND g.battle_set = b.battle_set
     AND g.battle_season = b.battle_season
    WHERE b.t_hash IS NOT NULL
      AND (
        NOT p_exclude_overkills
        OR NOT b.is_overkill
        OR b."damageDealt" >= COALESCE(g.non_overkill_avg, 0)
      )
  ),
  aggregated AS (
    SELECT
      b.t_hash,
      public.get_team_display(b."heroDetails", b."machineOfWarDetails") AS t_composition,
      public.get_meta_team(b."heroDetails") AS t_meta_team,
      b.parent_boss_type AS t_boss_type,
      mode() WITHIN GROUP (ORDER BY b.d_boss_unit_id) AS t_boss_unit_id,
      b.enc_index AS t_encounter_index,
      b."encounterType" AS t_encounter_type,
      b.battle_rarity AS t_rarity,
      b.battle_set AS t_set,
      public.get_rarity_set(b.battle_rarity, b.battle_set) AS t_rarity_set,
      b.battle_season AS t_season,
      COUNT(*) AS t_attack_count,
      MAX(b."damageDealt") AS t_damage_max,
      PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS t_damage_p90,
      PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS t_damage_p75,
      AVG(b."damageDealt")::numeric AS t_damage_avg,
      STDDEV_POP(b."damageDealt")::numeric AS t_damage_stddev,
      (STDDEV_POP(b."damageDealt") / NULLIF(AVG(b."damageDealt"), 0) * 100)::numeric AS t_coef_variation,
      CASE WHEN COUNT(DISTINCT b.player_id) >= v_min THEN MIN(b."damageDealt") END AS t_damage_min,
      CASE WHEN COUNT(DISTINCT b.player_id) >= v_min THEN COUNT(DISTINCT b.player_id) END AS t_distinct_players,
      CASE WHEN COUNT(DISTINCT b.player_id) >= v_min THEN COUNT(DISTINCT b.guild_id) END AS t_distinct_guilds
    FROM battle_data AS b
    GROUP BY b.t_hash,
      public.get_team_display(b."heroDetails", b."machineOfWarDetails"),
      public.get_meta_team(b."heroDetails"), b.parent_boss_type, b.enc_index,
      b."encounterType", b.battle_rarity, b.battle_set,
      public.get_rarity_set(b.battle_rarity, b.battle_set), b.battle_season
    HAVING COUNT(*) >= v_min
  )
  SELECT
    a.t_hash, a.t_composition, a.t_meta_team, a.t_boss_type,
    a.t_boss_unit_id, COALESCE(m.boss_name, a.t_boss_type),
    a.t_encounter_index, a.t_encounter_type, a.t_rarity, a.t_set,
    a.t_rarity_set, a.t_season, a.t_attack_count, a.t_damage_max,
    a.t_damage_p90, a.t_damage_p75, a.t_damage_avg, a.t_damage_stddev,
    a.t_coef_variation, a.t_damage_min, a.t_distinct_players,
    a.t_distinct_guilds
  FROM aggregated AS a
  LEFT JOIN public.boss_mapping AS m
    ON m.boss_type = a.t_boss_type
   AND m.encounter_index = a.t_encounter_index
  ORDER BY a.t_attack_count DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_meta_atlas_season(p_season text)
 RETURNS TABLE(rows_affected bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET statement_timeout TO '120s'
 SET search_path TO 'public'
AS $function$
DECLARE
  upserted_count bigint;
BEGIN
  INSERT INTO public.meta_atlas_data (
    team_hash, team_composition, meta_team, boss_type, boss_unit_id, map_id,
    sub_boss_name, encounter_index, encounter_type, rarity, set_num,
    rarity_set, season, attack_count, damage_max, damage_p90, damage_p75,
    damage_avg, damage_stddev, coef_variation, updated_at
  )
  SELECT team_hash, team_composition, meta_team, boss_type, boss_unit_id,
    public.extract_map_from_unit_id(boss_unit_id), sub_boss_name,
    encounter_index, encounter_type, rarity, set_num, rarity_set, season,
    attack_count, damage_max, damage_p90, damage_p75, damage_avg,
    damage_stddev, coef_variation, now()
  FROM public.get_meta_atlas_anonymous(10, true, true, 10000, ARRAY[p_season])
  ON CONFLICT (team_hash, boss_type, encounter_index, rarity, set_num, season)
  DO UPDATE SET
    team_composition = EXCLUDED.team_composition,
    meta_team = EXCLUDED.meta_team,
    boss_unit_id = EXCLUDED.boss_unit_id,
    map_id = EXCLUDED.map_id,
    sub_boss_name = EXCLUDED.sub_boss_name,
    encounter_type = EXCLUDED.encounter_type,
    rarity_set = EXCLUDED.rarity_set,
    attack_count = EXCLUDED.attack_count,
    damage_max = EXCLUDED.damage_max,
    damage_p90 = EXCLUDED.damage_p90,
    damage_p75 = EXCLUDED.damage_p75,
    damage_avg = EXCLUDED.damage_avg,
    damage_stddev = EXCLUDED.damage_stddev,
    coef_variation = EXCLUDED.coef_variation,
    updated_at = now()
  WHERE meta_atlas_data.attack_count IS DISTINCT FROM EXCLUDED.attack_count
     OR meta_atlas_data.damage_p90 IS DISTINCT FROM EXCLUDED.damage_p90
     OR meta_atlas_data.damage_max IS DISTINCT FROM EXCLUDED.damage_max
     OR meta_atlas_data.boss_unit_id IS DISTINCT FROM EXCLUDED.boss_unit_id
     OR meta_atlas_data.rarity_set IS DISTINCT FROM EXCLUDED.rarity_set
     OR meta_atlas_data.map_id IS DISTINCT FROM EXCLUDED.map_id
     OR meta_atlas_data.sub_boss_name IS DISTINCT FROM EXCLUDED.sub_boss_name
     OR meta_atlas_data.damage_stddev IS DISTINCT FROM EXCLUDED.damage_stddev
     OR meta_atlas_data.coef_variation IS DISTINCT FROM EXCLUDED.coef_variation
     OR meta_atlas_data.team_composition IS DISTINCT FROM EXCLUDED.team_composition
     OR meta_atlas_data.meta_team IS DISTINCT FROM EXCLUDED.meta_team;

  GET DIAGNOSTICS upserted_count = ROW_COUNT;
  RETURN QUERY SELECT upserted_count;
END;
$function$;

DROP TRIGGER IF EXISTS trg_eot_gr_data_change_marks_insert ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_change_marks_update ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_change_marks_delete ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_change_marks_truncate ON public."EOT_GR_data";
DROP FUNCTION public.mark_raid_changes();
DROP FUNCTION public.meta_atlas_inputs_hash();
DROP TABLE public.raid_change_marks;
DROP TABLE public.meta_atlas_refresh_state;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261230010000' AND name = 'refresh_meta_atlas_only_when_changed';

NOTIFY pgrst, 'reload schema';
COMMIT;
