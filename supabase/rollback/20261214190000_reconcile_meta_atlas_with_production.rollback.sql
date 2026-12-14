-- Restore the production refresh that skipped rows whose only change was the
-- team text or meta team label. The other objects this migration touched were
-- already identical on production, so they need no rollback there.
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Meta Atlas migration requires postgres';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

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
     OR meta_atlas_data.coef_variation IS DISTINCT FROM EXCLUDED.coef_variation;

  GET DIAGNOSTICS upserted_count = ROW_COUNT;
  RETURN QUERY SELECT upserted_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.refresh_meta_atlas_season(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.refresh_meta_atlas_season(text) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
