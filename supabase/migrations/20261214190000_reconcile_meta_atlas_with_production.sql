-- target-db: general
-- Rollback: supabase/rollback/20261214190000_reconcile_meta_atlas_with_production.rollback.sql

-- Match production's Meta Atlas columns, functions and grants; the one change is
-- that a refresh also rewrites rows whose team text or meta team label moved.
-- Drop first only where a replayed database has an older result type.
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

ALTER TABLE public.meta_atlas_data
  ADD COLUMN IF NOT EXISTS damage_stddev numeric,
  ADD COLUMN IF NOT EXISTS coef_variation numeric;

DO $drop_changed_results$
DECLARE
  v_sig regprocedure;
  v_expected text;
BEGIN
  FOR v_sig, v_expected IN
    SELECT to_regprocedure(sig), expected FROM (VALUES
      ('public._get_meta_atlas_aggregate_core(integer,boolean,boolean,integer,text[])', 'TABLE(team_hash text, team_composition text, meta_team text, boss_type text, boss_unit_id text, sub_boss_name text, encounter_index integer, encounter_type text, rarity text, set_num integer, rarity_set text, season text, attack_count bigint, damage_max bigint, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, damage_stddev numeric, coef_variation numeric, damage_min bigint, distinct_players bigint, distinct_guilds bigint)'),
      ('public.get_meta_atlas_anonymous(integer,boolean,boolean,integer,text[])', 'TABLE(team_hash text, team_composition text, meta_team text, boss_type text, boss_unit_id text, sub_boss_name text, encounter_index integer, encounter_type text, rarity text, set_num integer, rarity_set text, season text, attack_count bigint, damage_max bigint, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, damage_stddev numeric, coef_variation numeric)'),
      ('public.get_meta_atlas_authenticated(integer,boolean,boolean,integer,text[])', 'TABLE(team_hash text, team_composition text, meta_team text, boss_type text, boss_unit_id text, sub_boss_name text, encounter_index integer, encounter_type text, rarity text, set_num integer, rarity_set text, season text, attack_count bigint, damage_max bigint, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, damage_stddev numeric, coef_variation numeric, damage_min bigint, distinct_players bigint, distinct_guilds bigint)'),
      ('public.get_seasonal_meta_atlas_top_teams(text[],text[],integer,integer)', 'TABLE(boss_type text, encounter_index integer, rarity_set text, team_hash text, team_composition text, meta_team text, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, attack_count bigint, season text, damage_stddev numeric, coef_variation numeric)')
    ) AS t(sig, expected)
  LOOP
    IF v_sig IS NOT NULL AND pg_get_function_result(v_sig) <> v_expected THEN
      EXECUTE format('DROP FUNCTION %s', v_sig);
    END IF;
  END LOOP;
END;
$drop_changed_results$;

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

CREATE OR REPLACE FUNCTION public.get_meta_atlas_anonymous(p_min_attacks integer DEFAULT 10, p_exclude_overkills boolean DEFAULT true, p_exclude_retreats boolean DEFAULT true, p_retreat_threshold integer DEFAULT 10000, p_seasons text[] DEFAULT NULL::text[])
 RETURNS TABLE(team_hash text, team_composition text, meta_team text, boss_type text, boss_unit_id text, sub_boss_name text, encounter_index integer, encounter_type text, rarity text, set_num integer, rarity_set text, season text, attack_count bigint, damage_max bigint, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, damage_stddev numeric, coef_variation numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT team_hash, team_composition, meta_team, boss_type, boss_unit_id,
    sub_boss_name, encounter_index, encounter_type, rarity, set_num,
    rarity_set, season, attack_count, damage_max, damage_p90, damage_p75,
    damage_avg, damage_stddev, coef_variation
  FROM public._get_meta_atlas_aggregate_core(
    GREATEST(COALESCE(p_min_attacks, 10), 10), p_exclude_overkills,
    p_exclude_retreats, p_retreat_threshold, p_seasons
  );
$function$;

CREATE OR REPLACE FUNCTION public.get_meta_atlas_authenticated(p_min_attacks integer DEFAULT 10, p_exclude_overkills boolean DEFAULT true, p_exclude_retreats boolean DEFAULT true, p_retreat_threshold integer DEFAULT 10000, p_seasons text[] DEFAULT NULL::text[])
 RETURNS TABLE(team_hash text, team_composition text, meta_team text, boss_type text, boss_unit_id text, sub_boss_name text, encounter_index integer, encounter_type text, rarity text, set_num integer, rarity_set text, season text, attack_count bigint, damage_max bigint, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, damage_stddev numeric, coef_variation numeric, damage_min bigint, distinct_players bigint, distinct_guilds bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT *
  FROM public._get_meta_atlas_aggregate_core(
    GREATEST(COALESCE(p_min_attacks, 10), 10), p_exclude_overkills,
    p_exclude_retreats, p_retreat_threshold, p_seasons
  );
$function$;

CREATE OR REPLACE FUNCTION public.get_meta_atlas_banded_by_player_power(p_min_attacks_per_band integer DEFAULT 10, p_exclude_overkills boolean DEFAULT true, p_exclude_retreats boolean DEFAULT true, p_retreat_threshold integer DEFAULT 10000, p_seasons text[] DEFAULT NULL::text[])
 RETURNS TABLE(team_hash text, team_composition text, meta_team text, boss_type text, sub_boss_name text, encounter_type text, rarity text, tier bigint, season text, power_band integer, power_band_floor numeric, power_band_ceil numeric, attack_count bigint, damage_max bigint, damage_p90 numeric, damage_p75 numeric, damage_avg numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  WITH banded AS (
    SELECT d."heroDetails", d."machineOfWarDetails", d."Name" AS boss_name,
      public.get_sub_boss_name(d."Name", d."encounterIndex") AS sub_boss,
      public.generate_team_hash(d."heroDetails", d."machineOfWarDetails") AS team_hash_v,
      public.get_team_display(d."heroDetails", d."machineOfWarDetails") AS team_disp,
      public.get_meta_team(d."heroDetails") AS meta_team_v,
      d."encounterType", d.rarity AS battle_rarity, d.tier AS battle_tier,
      d."Season" AS battle_season, d."damageDealt", pm.player_power,
      NTILE(5) OVER (
        PARTITION BY d."Name", public.get_sub_boss_name(d."Name", d."encounterIndex"),
          d."encounterType", d.rarity, d.tier, d."Season",
          public.generate_team_hash(d."heroDetails", d."machineOfWarDetails")
        ORDER BY pm.player_power NULLS FIRST
      ) AS power_band
    FROM public."EOT_GR_data" AS d
    LEFT JOIN public.player_mapping AS pm
      ON pm.player_id = d."userId" AND pm.is_current = true
    WHERE d."damageType" = 'Battle'
      AND d."heroDetails" IS NOT NULL AND d."heroDetails" NOT IN ('[]', '')
      AND (NOT p_exclude_retreats OR d."damageDealt" >= p_retreat_threshold)
      AND (NOT p_exclude_overkills OR d."remainingHp" IS NULL OR d."remainingHp" > 0)
      AND (p_seasons IS NULL OR d."Season" = ANY(p_seasons))
      AND pm.player_power IS NOT NULL
  ), aggregated AS (
    SELECT b.team_hash_v, b.team_disp, b.meta_team_v, b.boss_name,
      b.sub_boss, b."encounterType", b.battle_rarity, b.battle_tier,
      b.battle_season, b.power_band,
      MIN(b.player_power)::numeric AS band_floor,
      MAX(b.player_power)::numeric AS band_ceil,
      COUNT(*) AS attacks, MAX(b."damageDealt") AS damage_max,
      PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS damage_p90,
      PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS damage_p75,
      AVG(b."damageDealt")::numeric AS damage_avg
    FROM banded AS b
    WHERE b.team_hash_v IS NOT NULL
    GROUP BY b.team_hash_v, b.team_disp, b.meta_team_v, b.boss_name,
      b.sub_boss, b."encounterType", b.battle_rarity, b.battle_tier,
      b.battle_season, b.power_band
    HAVING COUNT(*) >= p_min_attacks_per_band
  )
  SELECT a.team_hash_v, a.team_disp, a.meta_team_v, a.boss_name, a.sub_boss,
    a."encounterType", a.battle_rarity, a.battle_tier, a.battle_season,
    a.power_band, a.band_floor, a.band_ceil, a.attacks, a.damage_max,
    a.damage_p90, a.damage_p75, a.damage_avg
  FROM aggregated AS a
  ORDER BY a.boss_name, a.meta_team_v, a.battle_rarity, a.battle_tier, a.power_band;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_meta_atlas_banded_by_team_power(p_min_attacks_per_band integer DEFAULT 10, p_exclude_overkills boolean DEFAULT true, p_exclude_retreats boolean DEFAULT true, p_retreat_threshold integer DEFAULT 10000, p_seasons text[] DEFAULT NULL::text[])
 RETURNS TABLE(team_hash text, team_composition text, meta_team text, boss_type text, sub_boss_name text, encounter_type text, rarity text, tier bigint, season text, power_band integer, power_band_floor numeric, power_band_ceil numeric, mow_power_floor numeric, mow_power_ceil numeric, attack_count bigint, damage_max bigint, damage_p99 numeric, damage_p90 numeric, damage_p75 numeric, damage_p50 numeric, damage_avg numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  WITH banded AS (
    SELECT d."heroDetails", d."machineOfWarDetails", d."Name" AS boss_name,
      public.get_sub_boss_name(d."Name", d."encounterIndex") AS sub_boss,
      public.generate_team_hash(d."heroDetails", d."machineOfWarDetails") AS team_hash_v,
      public.get_team_display(d."heroDetails", d."machineOfWarDetails") AS team_disp,
      public.get_meta_team(d."heroDetails") AS meta_team_v,
      d."encounterType", d.rarity AS battle_rarity, d.tier AS battle_tier,
      d."Season" AS battle_season, d."damageDealt",
      public.get_team_hero_power(d."heroDetails") AS team_hero_power,
      public.get_mow_power(d."machineOfWarDetails") AS mow_power,
      NTILE(5) OVER (
        PARTITION BY d."Name", public.get_sub_boss_name(d."Name", d."encounterIndex"),
          d."encounterType", d.rarity, d.tier, d."Season",
          public.generate_team_hash(d."heroDetails", d."machineOfWarDetails")
        ORDER BY public.get_team_hero_power(d."heroDetails") NULLS FIRST
      ) AS power_band
    FROM public."EOT_GR_data" AS d
    WHERE d."damageType" = 'Battle'
      AND d."heroDetails" IS NOT NULL AND d."heroDetails" NOT IN ('[]', '')
      AND (NOT p_exclude_retreats OR d."damageDealt" >= p_retreat_threshold)
      AND (NOT p_exclude_overkills OR d."remainingHp" IS NULL OR d."remainingHp" > 0)
      AND (p_seasons IS NULL OR d."Season" = ANY(p_seasons))
  ), aggregated AS (
    SELECT b.team_hash_v, b.team_disp, b.meta_team_v, b.boss_name,
      b.sub_boss, b."encounterType", b.battle_rarity, b.battle_tier,
      b.battle_season, b.power_band,
      MIN(b.team_hero_power)::numeric AS band_floor,
      MAX(b.team_hero_power)::numeric AS band_ceil,
      MIN(b.mow_power)::numeric AS mow_floor,
      MAX(b.mow_power)::numeric AS mow_ceil,
      COUNT(*) AS attacks, MAX(b."damageDealt") AS damage_max,
      PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS damage_p99,
      PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS damage_p90,
      PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS damage_p75,
      PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY b."damageDealt")::numeric AS damage_p50,
      AVG(b."damageDealt")::numeric AS damage_avg
    FROM banded AS b
    WHERE b.team_hash_v IS NOT NULL AND b.team_hero_power IS NOT NULL
    GROUP BY b.team_hash_v, b.team_disp, b.meta_team_v, b.boss_name,
      b.sub_boss, b."encounterType", b.battle_rarity, b.battle_tier,
      b.battle_season, b.power_band
    HAVING COUNT(*) >= p_min_attacks_per_band
  )
  SELECT a.team_hash_v, a.team_disp, a.meta_team_v, a.boss_name, a.sub_boss,
    a."encounterType", a.battle_rarity, a.battle_tier, a.battle_season,
    a.power_band, a.band_floor, a.band_ceil, a.mow_floor, a.mow_ceil,
    a.attacks, a.damage_max, a.damage_p99, a.damage_p90, a.damage_p75,
    a.damage_p50, a.damage_avg
  FROM aggregated AS a
  ORDER BY a.boss_name, a.meta_team_v, a.battle_rarity, a.battle_tier, a.power_band;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_meta_atlas_team_floor(p_team_hash text, p_boss_type text, p_boss_unit_id text DEFAULT NULL::text, p_encounter_index integer DEFAULT 0, p_rarity_set text DEFAULT NULL::text, p_season text DEFAULT NULL::text, p_exclude_overkills boolean DEFAULT true, p_exclude_retreats boolean DEFAULT true, p_retreat_threshold integer DEFAULT 10000)
 RETURNS TABLE(team_hash text, unit_id text, min_rank_name text, min_rank_index integer, min_stars integer, sample_hits integer, sample_players integer, p90_damage numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
#variable_conflict use_column
DECLARE
  v_p90 numeric;
BEGIN
  SELECT mad.damage_p90
  INTO v_p90
  FROM public.meta_atlas_data AS mad
  WHERE mad.team_hash = p_team_hash
    AND mad.boss_type = p_boss_type
    AND mad.encounter_index = p_encounter_index
    AND mad.rarity_set = p_rarity_set
    AND mad.season = p_season
  LIMIT 1;

  IF v_p90 IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH team_hits AS (
    SELECT
      d."displayName" AS display_name,
      d."damageDealt" AS damage,
      d."heroDetails"::jsonb AS hero_details,
      d."machineOfWarDetails"::jsonb AS mow_details
    FROM public."EOT_GR_data" AS d
    WHERE d."damageType" = 'Battle'
      AND d."heroDetails" IS NOT NULL
      AND d."heroDetails" NOT IN ('[]', '')
      AND (
        d."type" = p_boss_type
        OR ((d."type" IS NULL OR d."type" = '') AND d."Name" = p_boss_type)
      )
      AND COALESCE(d."encounterIndex", 0) = p_encounter_index
      AND public.get_rarity_set(d.rarity, d.set) = p_rarity_set
      AND d."Season" = p_season
      AND public.generate_team_hash(
        d."heroDetails",
        d."machineOfWarDetails"
      ) = p_team_hash
      AND (p_boss_unit_id IS NULL OR d."unitId" = p_boss_unit_id)
      AND (NOT p_exclude_retreats OR d."damageDealt" >= p_retreat_threshold)
      AND (
        NOT p_exclude_overkills
        OR d."remainingHp" IS NULL
        OR d."remainingHp" > 0
      )
      AND d."damageDealt" >= v_p90
  ),
  team_players AS (
    SELECT DISTINCT hits.display_name
    FROM team_hits AS hits
    WHERE hits.display_name IS NOT NULL AND hits.display_name <> ''
  ),
  player_ids AS (
    SELECT DISTINCT mapping.user_id
    FROM public.player_mapping AS mapping
    JOIN team_players AS players
      ON lower(trim(mapping.display_name)) = lower(trim(players.display_name))
    WHERE mapping.is_current = true AND mapping.user_id IS NOT NULL
  ),
  team_units AS (
    SELECT DISTINCT units.unit_id
    FROM (
      SELECT jsonb_array_elements(hits.hero_details) ->> 'unitId' AS unit_id
      FROM team_hits AS hits
      UNION ALL
      SELECT hits.mow_details ->> 'unitId' AS unit_id
      FROM team_hits AS hits
      WHERE hits.mow_details IS NOT NULL AND hits.mow_details <> 'null'
    ) AS units
    WHERE units.unit_id IS NOT NULL AND units.unit_id <> ''
  ),
  roster_rows AS (
    SELECT
      mappings.unit_id,
      roster.rank_name,
      roster.stars,
      roster.user_id
    FROM public.player_roster AS roster
    JOIN public.hero_mappings AS mappings
      ON mappings.id = roster.hero_mapping_id
    WHERE roster.user_id IN (SELECT ids.user_id FROM player_ids AS ids)
      AND mappings.unit_id IN (SELECT units.unit_id FROM team_units AS units)
  ),
  roster_mapped AS (
    SELECT
      rows.unit_id,
      rows.user_id,
      rows.stars,
      CASE rows.rank_name
        WHEN 'Stone I' THEN 0 WHEN 'Stone II' THEN 1
        WHEN 'Stone III' THEN 2 WHEN 'Iron I' THEN 3
        WHEN 'Iron II' THEN 4 WHEN 'Iron III' THEN 5
        WHEN 'Bronze I' THEN 6 WHEN 'Bronze II' THEN 7
        WHEN 'Bronze III' THEN 8 WHEN 'Silver I' THEN 9
        WHEN 'Silver II' THEN 10 WHEN 'Silver III' THEN 11
        WHEN 'Gold I' THEN 12 WHEN 'Gold II' THEN 13
        WHEN 'Gold III' THEN 14 WHEN 'Diamond I' THEN 15
        WHEN 'Diamond II' THEN 16 WHEN 'Diamond III' THEN 17
        WHEN 'Adamantium I' THEN 18 WHEN 'Adamantium II' THEN 19
        WHEN 'Adamantium III' THEN 20 WHEN 'Mythic I' THEN 21
        WHEN 'Mythic II' THEN 22 WHEN 'Mythic III' THEN 23
        ELSE NULL
      END AS rank_index
    FROM roster_rows AS rows
  ),
  roster_floor AS (
    SELECT
      mapped.unit_id,
      min(mapped.rank_index) AS min_rank_index,
      min(mapped.stars) AS min_stars
    FROM roster_mapped AS mapped
    GROUP BY mapped.unit_id
  ),
  roster_resolved AS (
    SELECT
      floor.unit_id,
      floor.min_rank_index,
      floor.min_stars,
      CASE floor.min_rank_index
        WHEN 0 THEN 'Stone I' WHEN 1 THEN 'Stone II'
        WHEN 2 THEN 'Stone III' WHEN 3 THEN 'Iron I'
        WHEN 4 THEN 'Iron II' WHEN 5 THEN 'Iron III'
        WHEN 6 THEN 'Bronze I' WHEN 7 THEN 'Bronze II'
        WHEN 8 THEN 'Bronze III' WHEN 9 THEN 'Silver I'
        WHEN 10 THEN 'Silver II' WHEN 11 THEN 'Silver III'
        WHEN 12 THEN 'Gold I' WHEN 13 THEN 'Gold II'
        WHEN 14 THEN 'Gold III' WHEN 15 THEN 'Diamond I'
        WHEN 16 THEN 'Diamond II' WHEN 17 THEN 'Diamond III'
        WHEN 18 THEN 'Adamantium I' WHEN 19 THEN 'Adamantium II'
        WHEN 20 THEN 'Adamantium III' WHEN 21 THEN 'Mythic I'
        WHEN 22 THEN 'Mythic II' WHEN 23 THEN 'Mythic III'
        ELSE NULL
      END AS min_rank_name
    FROM roster_floor AS floor
  ),
  sample_stats AS (
    SELECT
      count(*)::integer AS sample_hits,
      (SELECT count(*) FROM team_players)::integer AS sample_players
    FROM team_hits
  )
  SELECT
    p_team_hash,
    units.unit_id,
    resolved.min_rank_name,
    resolved.min_rank_index,
    resolved.min_stars,
    stats.sample_hits,
    stats.sample_players,
    v_p90
  FROM team_units AS units
  LEFT JOIN roster_resolved AS resolved ON resolved.unit_id = units.unit_id
  CROSS JOIN sample_stats AS stats;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_seasonal_meta_atlas_top_teams(p_boss_types text[], p_rarity_sets text[], p_main_min_attacks integer DEFAULT 20, p_prime_min_attacks integer DEFAULT 10)
 RETURNS TABLE(boss_type text, encounter_index integer, rarity_set text, team_hash text, team_composition text, meta_team text, damage_p90 numeric, damage_p75 numeric, damage_avg numeric, attack_count bigint, season text, damage_stddev numeric, coef_variation numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ON (m.boss_type, m.rarity_set, COALESCE(m.encounter_index, 0))
    m.boss_type, COALESCE(m.encounter_index, 0), m.rarity_set, m.team_hash,
    m.team_composition, m.meta_team, m.damage_p90, m.damage_p75,
    m.damage_avg, m.attack_count, m.season, m.damage_stddev,
    m.coef_variation
  FROM public.meta_atlas_data AS m
  WHERE m.boss_type = ANY(p_boss_types)
    AND m.rarity_set = ANY(p_rarity_sets)
    AND m.meta_team IS NOT NULL
    AND COALESCE(m.encounter_index, 0) BETWEEN 0 AND 2
    AND m.attack_count >= CASE
      WHEN COALESCE(m.encounter_index, 0) = 0 THEN p_main_min_attacks
      ELSE p_prime_min_attacks
    END
  ORDER BY m.boss_type, m.rarity_set, COALESCE(m.encounter_index, 0),
    m.damage_p90 DESC NULLS LAST, m.attack_count DESC;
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

REVOKE ALL ON FUNCTION public._get_meta_atlas_aggregate_core(integer,boolean,boolean,integer,text[]) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_meta_atlas_anonymous(integer,boolean,boolean,integer,text[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_meta_atlas_anonymous(integer,boolean,boolean,integer,text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_meta_atlas_anonymous(integer,boolean,boolean,integer,text[]) TO service_role;
REVOKE ALL ON FUNCTION public.get_meta_atlas_authenticated(integer,boolean,boolean,integer,text[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_meta_atlas_authenticated(integer,boolean,boolean,integer,text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_meta_atlas_authenticated(integer,boolean,boolean,integer,text[]) TO service_role;
REVOKE ALL ON FUNCTION public.get_meta_atlas_banded_by_player_power(integer,boolean,boolean,integer,text[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_meta_atlas_banded_by_player_power(integer,boolean,boolean,integer,text[]) TO service_role;
REVOKE ALL ON FUNCTION public.get_meta_atlas_banded_by_team_power(integer,boolean,boolean,integer,text[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_meta_atlas_banded_by_team_power(integer,boolean,boolean,integer,text[]) TO service_role;
REVOKE ALL ON FUNCTION public.get_meta_atlas_team_floor(text,text,text,integer,text,text,boolean,boolean,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_meta_atlas_team_floor(text,text,text,integer,text,text,boolean,boolean,integer) TO service_role;
REVOKE ALL ON FUNCTION public.get_seasonal_meta_atlas_top_teams(text[],text[],integer,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_seasonal_meta_atlas_top_teams(text[],text[],integer,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_seasonal_meta_atlas_top_teams(text[],text[],integer,integer) TO service_role;
REVOKE ALL ON FUNCTION public.refresh_meta_atlas_season(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.refresh_meta_atlas_season(text) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
