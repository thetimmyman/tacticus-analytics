-- target-db: general
-- Undoes 20270102200000_meta_atlas_evidence.sql. Only derived figures are lost.
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Meta Atlas evidence requires the General database';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE OR REPLACE FUNCTION public.refresh_meta_atlas_season(p_season text)
 RETURNS TABLE(rows_affected bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET statement_timeout TO '120s'
 SET search_path TO 'public'
AS $function$
DECLARE
  upserted_count bigint;
  v_inputs text;
  v_marks bigint;
BEGIN
  -- A second caller would wait on the first one's rows; it returns instead.
  IF NOT pg_try_advisory_xact_lock(
    hashtext('refresh_meta_atlas_season'), hashtext(p_season)
  ) THEN
    RETURN QUERY SELECT 0::bigint;
    RETURN;
  END IF;

  v_inputs := public.meta_atlas_inputs_hash();
  -- Claim before reading raid rows: a later commit keeps its mark.
  DELETE FROM public.raid_change_marks AS m
  WHERE m.consumer = 'meta_atlas' AND m.season = p_season;
  GET DIAGNOSTICS v_marks = ROW_COUNT;

  -- Once a day regardless, in case a write bypassed the triggers.
  IF v_marks = 0 AND EXISTS (
    SELECT 1 FROM public.meta_atlas_refresh_state AS s
    WHERE s.season = p_season AND s.inputs_hash = v_inputs
      AND s.refreshed_at > clock_timestamp() - interval '24 hours'
  ) THEN
    RETURN QUERY SELECT 0::bigint;
    RETURN;
  END IF;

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
  INSERT INTO public.meta_atlas_refresh_state (season, inputs_hash, refreshed_at)
  VALUES (p_season, v_inputs, clock_timestamp())
  ON CONFLICT (season) DO UPDATE
  SET inputs_hash = EXCLUDED.inputs_hash, refreshed_at = EXCLUDED.refreshed_at;
  RETURN QUERY SELECT upserted_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.meta_atlas_inputs_hash()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT md5(concat_ws('|',
    (SELECT string_agg(ROW(h.unit_id, h.display_name)::text, ',' ORDER BY h.unit_id, h.display_name)
     FROM public.hero_mappings AS h),
    (SELECT string_agg(
       ROW(t.team_name, t.trigger_heroes, t.match_type, t.is_meta, t.sort_order)::text, ','
       ORDER BY t.sort_order, t.team_name)
     FROM public.meta_teams AS t),
    (SELECT string_agg(ROW(b.boss_type, b.encounter_index, b.boss_name)::text, ','
       ORDER BY b.boss_type, b.encounter_index, b.boss_name)
     FROM public.boss_mapping AS b),
    (SELECT string_agg(p.prosrc, ',' ORDER BY p.proname, p.oid)
     FROM pg_catalog.pg_proc AS p
     WHERE p.pronamespace = 'public'::regnamespace
       AND p.proname IN ('_get_meta_atlas_aggregate_core',
         'get_meta_atlas_anonymous', 'generate_team_hash',
         'get_team_display', 'get_meta_team', 'get_rarity_set',
         'extract_map_from_unit_id', 'refresh_meta_atlas_season'))
  ));
$function$;

DROP FUNCTION public._get_meta_atlas_evidence(text);
-- squawk-ignore ban-drop-column
ALTER TABLE public.meta_atlas_data
  DROP COLUMN runs,
  DROP COLUMN kills,
  DROP COLUMN weak_runs,
  DROP COLUMN players,
  DROP COLUMN guilds,
  DROP COLUMN run_p10,
  DROP COLUMN run_p25,
  DROP COLUMN run_median,
  DROP COLUMN run_mean,
  DROP COLUMN power_p10,
  DROP COLUMN power_median,
  DROP COLUMN power_p90,
  DROP COLUMN reference_power,
  DROP COLUMN power_slope,
  DROP COLUMN typical_damage,
  DROP COLUMN typical_low,
  DROP COLUMN typical_high;

NOTIFY pgrst, 'reload schema';
COMMIT;
