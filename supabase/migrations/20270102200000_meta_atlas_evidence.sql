-- Store what a fair lineup comparison needs next to each Meta Atlas row: every
-- battle that was not a kill, weak ones included, and the damage a typical
-- player does with it at the hero power usual for that fight.
-- target-db: general
-- Rollback: supabase/rollback/20270102200000_meta_atlas_evidence.rollback.sql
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

ALTER TABLE public.meta_atlas_data
  ADD COLUMN runs bigint,
  ADD COLUMN kills bigint,
  ADD COLUMN weak_runs bigint,
  ADD COLUMN players bigint,
  ADD COLUMN guilds bigint,
  ADD COLUMN run_p10 bigint,
  ADD COLUMN run_p25 bigint,
  ADD COLUMN run_median bigint,
  ADD COLUMN run_mean bigint,
  ADD COLUMN power_p10 bigint,
  ADD COLUMN power_median bigint,
  ADD COLUMN power_p90 bigint,
  ADD COLUMN reference_power bigint,
  ADD COLUMN power_slope numeric,
  ADD COLUMN typical_damage bigint,
  ADD COLUMN typical_low bigint,
  ADD COLUMN typical_high bigint;

COMMENT ON COLUMN public.meta_atlas_data.runs IS
  'Battles that did not kill the boss, including those under 10,000 damage.';
COMMENT ON COLUMN public.meta_atlas_data.power_slope IS
  'Percent more damage per percent more hero power, within lineups in this fight.';
COMMENT ON COLUMN public.meta_atlas_data.typical_damage IS
  'Median over players, at reference_power and without each player''s own strength.';
COMMENT ON COLUMN public.meta_atlas_data.typical_low IS
  'Lower end of the 95% interval around typical_damage.';

-- One player counts once however often they attack. Kills are left out because
-- the boss's remaining health, not the lineup, limited them.
CREATE FUNCTION public._get_meta_atlas_evidence(p_season text)
RETURNS TABLE (
  team_hash text, boss_type text, encounter_index integer, rarity text,
  set_num integer, runs bigint, kills bigint, weak_runs bigint, players bigint,
  guilds bigint, run_p10 bigint, run_p25 bigint, run_median bigint,
  run_mean bigint, power_p10 bigint, power_median bigint, power_p90 bigint,
  reference_power bigint, power_slope numeric, typical_damage bigint,
  typical_low bigint, typical_high bigint
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
SET enable_nestloop TO off
SET jit TO off
AS $function$
WITH rows AS (
  SELECT generate_team_hash(d."heroDetails", d."machineOfWarDetails") AS hash,
    d.type AS boss, COALESCE(d."encounterIndex", 0) AS enc, d.rarity AS rar,
    d.set AS tier,
    COALESCE(NULLIF(BTRIM(d."userId"), ''), 'row:' || d.id) AS player,
    NULLIF(BTRIM(d."Guild"), '') AS guild, d."damageDealt"::float8 AS dmg,
    COALESCE(d."remainingHp" = 0, false) AS killed, h.pow
  FROM "EOT_GR_data" AS d
  CROSS JOIN LATERAL (
    SELECT avg(CASE WHEN jsonb_typeof(e -> 'power') = 'number'
      THEN (e ->> 'power')::float8 END) AS pow, count(*) AS heroes
    FROM jsonb_array_elements(CASE WHEN d."heroDetails" IS JSON ARRAY
      THEN d."heroDetails"::jsonb ELSE '[]'::jsonb END) AS e
  ) AS h
  WHERE d."Season" = p_season AND d."damageType" = 'Battle' AND d.type <> ''
    AND d."damageDealt" >= 0 AND h.heroes = 5 AND h.pow > 0
), battles AS MATERIALIZED (
  SELECT rows.*, dense_rank() OVER (ORDER BY boss, enc, rar, tier) AS fight,
    dense_rank() OVER (ORDER BY boss, enc, rar, tier, hash) AS team
  FROM rows
), totals AS (
  SELECT fight, team, min(hash) AS hash, min(boss) AS boss, min(enc) AS enc,
    min(rar) AS rar, min(tier) AS tier,
    count(*) FILTER (WHERE NOT killed) AS runs,
    count(*) FILTER (WHERE killed) AS kills,
    count(*) FILTER (WHERE NOT killed AND dmg < 10000) AS weak,
    count(DISTINCT guild) AS guilds,
    percentile_cont(ARRAY[0.1, 0.25, 0.5]) WITHIN GROUP (ORDER BY dmg)
      FILTER (WHERE NOT killed) AS dmg,
    avg(dmg::numeric) FILTER (WHERE NOT killed) AS mean,
    percentile_cont(ARRAY[0.1, 0.5, 0.9]) WITHIN GROUP (ORDER BY pow)
      FILTER (WHERE NOT killed) AS pow
  FROM battles GROUP BY fight, team
), centred AS (
  SELECT fight, ln(pow) - avg(ln(pow)) OVER w AS x,
    ln(dmg) - avg(ln(dmg)) OVER w AS y
  FROM battles WHERE NOT killed AND dmg >= 10000
  WINDOW w AS (PARTITION BY team)
), fits AS (
  SELECT fight, count(*) AS n, sum(x * y) / NULLIF(sum(x * x), 0) AS slope
  FROM centred GROUP BY GROUPING SETS ((fight), ())
), fights AS (
  -- A fight with under 300 battles borrows the season's slope. Rounded, so a
  -- repeated refresh gives the same figures and writes nothing.
  SELECT b.fight, percentile_cont(0.5) WITHIN GROUP (ORDER BY b.pow) AS ref,
    round(LEAST(2.5, GREATEST(0, COALESCE(min(own.slope), min(season.slope), 1)))::numeric, 2) AS slope
  FROM battles AS b
  LEFT JOIN fits AS own ON own.fight = b.fight AND own.n >= 300
  LEFT JOIN fits AS season ON season.fight IS NULL
  WHERE NOT b.killed GROUP BY b.fight
), results AS (
  -- One figure per player and lineup, at the hero power usual for the fight.
  SELECT b.fight, b.team, b.player, ln(GREATEST(1, percentile_cont(0.5) WITHIN
    GROUP (ORDER BY b.dmg * power(f.ref / b.pow, f.slope::float8)))) AS dmg
  FROM battles AS b JOIN fights AS f ON f.fight = b.fight
  WHERE NOT b.killed GROUP BY b.fight, b.team, b.player
), middles AS (
  SELECT team, percentile_cont(0.5) WITHIN GROUP (ORDER BY dmg) AS mid
  FROM results GROUP BY team
), leads AS (
  -- How far a player is ahead of others on the same lineups, in one fight.
  SELECT r.player, r.fight, count(*) AS n,
    sum(LEAST(1, GREATEST(-1, r.dmg - m.mid))) AS lead
  FROM results AS r JOIN middles AS m ON m.team = r.team
  GROUP BY r.player, r.fight
), strengths AS (
  -- The same in all their other fights, pulled towards zero when there are few.
  SELECT player, fight,
    (sum(lead) OVER w - lead) / (sum(n) OVER w - n + 1) AS strength
  FROM leads WINDOW w AS (PARTITION BY player)
), players AS (
  SELECT r.team, exp(r.dmg - s.strength) AS dmg
  FROM results AS r
  JOIN strengths AS s ON s.player = r.player AND s.fight = r.fight
), ranked AS (
  SELECT team, dmg, row_number() OVER (PARTITION BY team ORDER BY dmg) AS i,
    count(*) OVER (PARTITION BY team) AS n
  FROM players
), typical AS (
  -- Distribution-free 95% interval for a median, by rank.
  SELECT team, max(n) AS players,
    percentile_cont(0.5) WITHIN GROUP (ORDER BY dmg) AS mid,
    max(dmg) FILTER (WHERE i = GREATEST(1, floor((n - 1.96 * sqrt(n)) / 2))) AS low,
    max(dmg) FILTER (WHERE i = LEAST(n, ceil(1 + (n + 1.96 * sqrt(n)) / 2))) AS high
  FROM ranked GROUP BY team
)
SELECT t.hash, t.boss, t.enc, t.rar, t.tier, t.runs, t.kills, t.weak,
  y.players, t.guilds, round(t.dmg[1])::bigint, round(t.dmg[2])::bigint,
  round(t.dmg[3])::bigint, round(t.mean)::bigint, round(t.pow[1])::bigint,
  round(t.pow[2])::bigint, round(t.pow[3])::bigint, round(f.ref)::bigint,
  f.slope, round(y.mid)::bigint, round(y.low)::bigint, round(y.high)::bigint
FROM totals AS t
JOIN typical AS y ON y.team = t.team
JOIN fights AS f ON f.fight = t.fight
$function$;
REVOKE ALL ON FUNCTION public._get_meta_atlas_evidence(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._get_meta_atlas_evidence(text)
  FROM anon, authenticated, service_role;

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
    damage_avg, damage_stddev, coef_variation, updated_at,
    runs, kills, weak_runs, players, guilds, run_p10, run_p25, run_median,
    run_mean, power_p10, power_median, power_p90, reference_power,
    power_slope, typical_damage, typical_low, typical_high
  )
  SELECT team_hash, team_composition, meta_team, boss_type, boss_unit_id,
    public.extract_map_from_unit_id(boss_unit_id), sub_boss_name,
    encounter_index, encounter_type, rarity, set_num, rarity_set, season,
    attack_count, damage_max, damage_p90, damage_p75, damage_avg,
    damage_stddev, coef_variation, now(),
    runs, kills, weak_runs, players, guilds, run_p10, run_p25, run_median,
    run_mean, power_p10, power_median, power_p90, reference_power,
    power_slope, typical_damage, typical_low, typical_high
  FROM public.get_meta_atlas_anonymous(10, true, true, 10000, ARRAY[p_season])
  LEFT JOIN public._get_meta_atlas_evidence(p_season)
    USING (team_hash, boss_type, encounter_index, rarity, set_num)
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
    runs = EXCLUDED.runs,
    kills = EXCLUDED.kills,
    weak_runs = EXCLUDED.weak_runs,
    players = EXCLUDED.players,
    guilds = EXCLUDED.guilds,
    run_p10 = EXCLUDED.run_p10,
    run_p25 = EXCLUDED.run_p25,
    run_median = EXCLUDED.run_median,
    run_mean = EXCLUDED.run_mean,
    power_p10 = EXCLUDED.power_p10,
    power_median = EXCLUDED.power_median,
    power_p90 = EXCLUDED.power_p90,
    reference_power = EXCLUDED.reference_power,
    power_slope = EXCLUDED.power_slope,
    typical_damage = EXCLUDED.typical_damage,
    typical_low = EXCLUDED.typical_low,
    typical_high = EXCLUDED.typical_high,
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
     OR (meta_atlas_data.runs, meta_atlas_data.kills,
         meta_atlas_data.weak_runs, meta_atlas_data.players,
         meta_atlas_data.guilds, meta_atlas_data.run_p10,
         meta_atlas_data.run_p25, meta_atlas_data.run_median,
         meta_atlas_data.run_mean, meta_atlas_data.power_p10,
         meta_atlas_data.power_median, meta_atlas_data.power_p90,
         meta_atlas_data.reference_power, meta_atlas_data.power_slope,
         meta_atlas_data.typical_damage, meta_atlas_data.typical_low,
         meta_atlas_data.typical_high)
       IS DISTINCT FROM (EXCLUDED.runs, EXCLUDED.kills, EXCLUDED.weak_runs, EXCLUDED.players,
         EXCLUDED.guilds, EXCLUDED.run_p10, EXCLUDED.run_p25,
         EXCLUDED.run_median, EXCLUDED.run_mean, EXCLUDED.power_p10,
         EXCLUDED.power_median, EXCLUDED.power_p90, EXCLUDED.reference_power,
         EXCLUDED.power_slope, EXCLUDED.typical_damage, EXCLUDED.typical_low,
         EXCLUDED.typical_high)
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
         'extract_map_from_unit_id', 'refresh_meta_atlas_season',
         '_get_meta_atlas_evidence'))
  ));
$function$;

NOTIFY pgrst, 'reload schema';
COMMIT;
