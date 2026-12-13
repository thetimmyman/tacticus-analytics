-- target-db: general
-- Rollback: supabase/rollback/20261213223400_player_season_comparisons.rollback.sql
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Player statistics migration requires postgres';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE OR REPLACE FUNCTION public.get_player_stats_comprehensive(p_guild_code text, p_season text, p_display_name text) RETURNS jsonb
    LANGUAGE sql SECURITY INVOKER
    SET search_path = pg_catalog, public, pg_temp
    AS $$
WITH roster AS (
    SELECT pm.player_id
    FROM public.player_mapping pm
    WHERE pm.guild_code = p_guild_code AND pm.is_current
      AND pm.display_name = p_display_name
  ),
  subject AS (
    -- The picker lists past participants too. Never combine namesakes.
    SELECT CASE WHEN EXISTS (SELECT 1 FROM roster)
      THEN (SELECT min(player_id) FROM roster HAVING count(*) = 1)
      ELSE (
        SELECT min(log."userId") FROM public."EOT_GR_data" log
        WHERE log."Guild" = p_guild_code AND log."Season" = p_season
          AND log."damageType" = 'Battle' AND log."displayName" = p_display_name
        HAVING count(DISTINCT log."userId") = 1
           AND count(nullif(log."userId", '')) = count(*)
      )
    END AS player_id
  ),
cluster_info AS (
  SELECT cluster_code
  FROM guild_config
  WHERE guild_code = p_guild_code
  LIMIT 1
),
battle AS (
  SELECT
    "Name" AS name,
    tier,
    set,
    "encounterId" AS encounter_id,
    "damageDealt" AS damage_dealt,
    "damageType" AS damage_type,
    "maxHp" AS max_hp,
    "remainingHp" AS remaining_hp,
    rarity,
    "loopIndex" AS loop_index,
    ( "remainingHp" = 0 AND "maxHp" > 0 AND "damageDealt" > 0 AND "damageDealt" < "maxHp" AND "damageType" = 'Battle' ) AS is_sweep,
    ( "remainingHp" = 0 AND "damageDealt" >= "maxHp" AND "damageType" = 'Battle' ) AS is_one_shot,
    ( "damageType" = 'Battle' AND "damageDealt" = 0 ) AS is_crash
  FROM "EOT_GR_data"
  WHERE "Guild" = p_guild_code
    AND "Season" = p_season
    AND "userId" = (SELECT player_id FROM subject)
),
agg AS (
  SELECT
    coalesce(sum(CASE WHEN damage_type IN ('Battle','Bomb') THEN damage_dealt END), 0) AS total_damage,
    avg(nullif(CASE
      WHEN damage_type = 'Battle'
        AND NOT is_sweep
        AND damage_dealt > 0
      THEN damage_dealt
    END, 0)) AS avg_damage_per_hit,
    count(*) FILTER (WHERE damage_type = 'Battle') AS tokens_used,
    count(*) FILTER (WHERE damage_type = 'Bomb') AS bombs_used,
    count(*) FILTER (WHERE damage_type = 'Battle' AND rarity IN ('Legendary','Mythic')) AS legendary_tokens_used,
    count(*) FILTER (WHERE damage_type = 'Bomb' AND rarity IN ('Legendary','Mythic')) AS legendary_bombs_used,
    count(*) FILTER (WHERE remaining_hp = 0 AND damage_dealt > 0) AS kills,
    count(*) FILTER (WHERE is_sweep) AS sweeps,
    count(*) FILTER (WHERE is_one_shot) AS one_shots,
    count(*) FILTER (WHERE is_crash) AS crashes
  FROM battle
),
-- Reference averages: sweep-free baselines — per name+rarity+set
guild_avg AS (
  SELECT
    "Name" AS name,
    rarity,
    set AS set_val,
    CASE WHEN "encounterId" = 0 THEN 'boss' ELSE 'prime' END AS kind,
    avg("damageDealt")::numeric AS avg_damage
  FROM "EOT_GR_data"
  WHERE "Guild" = p_guild_code
    AND "Season" = p_season
    AND "damageType" = 'Battle'
    AND rarity IN ('Legendary', 'Mythic')
    AND "damageDealt" > 0
    AND NOT ("remainingHp" = 0 AND "maxHp" > 0 AND "damageDealt" < "maxHp")
  GROUP BY "Name", rarity, set, CASE WHEN "encounterId" = 0 THEN 'boss' ELSE 'prime' END
),
cluster_avg AS (
  SELECT
    e."Name" AS name,
    e.rarity,
    e.set AS set_val,
    CASE WHEN e."encounterId" = 0 THEN 'boss' ELSE 'prime' END AS kind,
    avg(e."damageDealt")::numeric AS avg_damage
  FROM "EOT_GR_data" e
  JOIN guild_config gc ON gc.guild_code = e."Guild"
  CROSS JOIN cluster_info ci
  WHERE e."Season" = p_season
    AND gc.cluster_code = ci.cluster_code
    AND e."damageType" = 'Battle'
    AND e.rarity IN ('Legendary', 'Mythic')
    AND e."damageDealt" > 0
    AND NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
    AND ci.cluster_code IS NOT NULL
  GROUP BY e."Name", e.rarity, e.set, CASE WHEN e."encounterId" = 0 THEN 'boss' ELSE 'prime' END
),
-- Player per-boss stats: grouped by name+rarity+set
bosses AS (
  SELECT
    CASE WHEN min(encounter_id) = 0 THEN 'boss' ELSE 'prime' END AS kind,
    concat(name, '_', rarity, '_', set) AS boss_key,
    name,
    set AS set_val,
    max(tier) AS tier_max,
    rarity,
    min(encounter_id) AS encounter_id,
    sum(damage_dealt) FILTER ( WHERE NOT is_sweep ) AS damage,
    count(*) FILTER ( WHERE damage_type = 'Battle' AND NOT is_sweep ) AS tokens,
    count(*) FILTER (WHERE NOT is_sweep AND damage_dealt > 0) AS scored,
    max(damage_dealt) AS biggest_hit,
    count(*) FILTER (WHERE is_sweep) AS sweeps,
    count(*) FILTER (WHERE is_one_shot) AS one_shots,
    count(*) FILTER (WHERE is_crash) AS crashes,
    count(*) FILTER (WHERE damage_type = 'Battle') AS total_tokens,
    sum(damage_dealt) FILTER (WHERE damage_type = 'Battle') AS total_damage_with_sweeps,
    avg(damage_dealt) FILTER (WHERE damage_type = 'Battle' AND NOT is_sweep AND damage_dealt > 0)::numeric AS player_avg,
    array_agg(damage_dealt::numeric) FILTER (WHERE is_sweep AND damage_dealt > 0) AS sweep_damages
  FROM battle
  WHERE rarity IN ('Legendary','Mythic') AND damage_type = 'Battle'
  GROUP BY name, rarity, set
),
boss_with_vs AS (
  -- Usage includes failed attempts. The score uses the same positive hits
  -- and reference-specific finishing hits as the season standings.
  SELECT b.*,
    calc_effective_battle_count(b.scored, b.sweep_damages, ga.avg_damage, b.player_avg) AS guild_weight,
    calc_effective_battle_count(b.scored, b.sweep_damages, ca.avg_damage, b.player_avg) AS cluster_weight,
    calc_boss_performance_pct(b.damage, b.scored, b.sweep_damages, ga.avg_damage, b.player_avg) AS vs_guild,
    calc_boss_performance_pct(b.damage, b.scored, b.sweep_damages, ca.avg_damage, b.player_avg) AS vs_cluster,
    coalesce(b.damage, 0) + coalesce(qualifying_sweep_sum(b.sweep_damages, greatest(b.player_avg, ga.avg_damage)), 0) AS adj_damage_guild
  FROM bosses b
  LEFT JOIN guild_avg ga ON ga.name = b.name AND ga.rarity = b.rarity AND ga.set_val = b.set_val AND ga.kind = b.kind
  LEFT JOIN cluster_avg ca ON ca.name = b.name AND ca.rarity = b.rarity AND ca.set_val = b.set_val AND ca.kind = b.kind
),
overall_weighted AS (
  SELECT
    sum(vs_guild * guild_weight) / nullif(sum(guild_weight), 0) AS weighted_vs_guild,
    sum(vs_cluster * cluster_weight) / nullif(sum(cluster_weight), 0) AS weighted_vs_cluster
  FROM boss_with_vs
),
targets AS (
  SELECT b.kind, b.boss_key,
      jsonb_build_object(
        'damage', coalesce(b.damage,0),
        'tokens', coalesce(b.tokens,0),
        'avgDamage', CASE WHEN b.guild_weight > 0 THEN b.adj_damage_guild::float / b.guild_weight ELSE 0 END,
        'biggestHit', coalesce(b.biggest_hit,0),
        'sweeps', coalesce(b.sweeps,0),
        'oneShots', coalesce(b.one_shots,0),
        'crashes', coalesce(b.crashes,0),
        'totalTokens', coalesce(b.total_tokens,0),
        'totalDamageWithSweeps', coalesce(b.total_damage_with_sweeps,0),
        'avgDamageWithSweeps', CASE WHEN b.total_tokens > 0 THEN b.total_damage_with_sweeps::float / b.total_tokens ELSE 0 END,
        'set', b.set_val,
        'tier', b.tier_max,
        'rarity', b.rarity,
        'encounterId', b.encounter_id,
        'vsGuildAvg', coalesce(b.vs_guild, 0),
        'hasGuildComparison', b.guild_weight > 0,
        'vsClusterAvg', coalesce(b.vs_cluster, 0),
        'hasClusterComparison', b.cluster_weight > 0,
        'qualifyingSweepsGuild', greatest(0, b.guild_weight - b.scored),
        'qualifyingSweepsCluster', greatest(0, b.cluster_weight - b.scored)
      ) AS detail
  FROM boss_with_vs b
),
boss_map AS (
  SELECT jsonb_object_agg(boss_key, detail) FILTER (WHERE kind = 'boss') AS boss_stats,
         jsonb_object_agg(boss_key, detail) FILTER (WHERE kind = 'prime') AS prime_stats
  FROM targets
),
historical_tokens AS (
  SELECT coalesce(
    jsonb_object_agg(season, token_count),
    '{}'::jsonb
  ) AS season_tokens
  FROM (
    SELECT "Season" AS season, count(*) AS token_count
    FROM "EOT_GR_data"
    WHERE "Guild" = p_guild_code
      AND "userId" = (SELECT player_id FROM subject)
      AND "damageType" = 'Battle'
      AND "damageDealt" > 0
    GROUP BY "Season"
  ) t
)
SELECT jsonb_build_object(
  'totalDamage', agg.total_damage,
  'avgDamagePerHit', coalesce(agg.avg_damage_per_hit, 0),
  'tokensUsed', agg.tokens_used,
  'bombsUsed', agg.bombs_used,
  'legendaryTokensUsed', agg.legendary_tokens_used,
  'legendaryBombsUsed', agg.legendary_bombs_used,
  'maxPossibleTokens', 0,
  'maxPossibleBombs', 0,
  'isTokenOffender', false,
  'isTokenAbuser', false,
  'kills', agg.kills,
  'sweeps', agg.sweeps,
  'oneShots', agg.one_shots,
  'crashes', agg.crashes,
  'vsClusterAvg', coalesce(ow.weighted_vs_cluster, 0),
  'hasClusterComparison', ow.weighted_vs_cluster IS NOT NULL,
  'vsGuildAvg', coalesce(ow.weighted_vs_guild, 0),
  'hasGuildComparison', ow.weighted_vs_guild IS NOT NULL,
  'weightedContribution', 0,
  'bossStats', coalesce(boss_map.boss_stats, '{}'::jsonb),
  'primeStats', coalesce(boss_map.prime_stats, '{}'::jsonb),
  'historicalTokens', coalesce(historical_tokens.season_tokens, '{}'::jsonb)
) AS result
FROM agg
CROSS JOIN boss_map
CROSS JOIN historical_tokens
CROSS JOIN overall_weighted ow;
$$;

CREATE OR REPLACE FUNCTION public.get_player_boss_rankings(p_player_name text, p_guild_code text, p_cluster_code text, p_season text) RETURNS TABLE(boss_name text, encounter_id integer, player_rank integer, total_players integer)
    LANGUAGE plpgsql SECURITY INVOKER
    SET search_path = pg_catalog, public, pg_temp
    AS $$
BEGIN
  RETURN QUERY
  WITH roster AS (
    SELECT pm.player_id
    FROM public.player_mapping pm
    WHERE pm.guild_code = p_guild_code AND pm.is_current
      AND pm.display_name = p_player_name
  ),
  subject AS (
    -- The picker lists past participants too. Never combine namesakes.
    SELECT CASE WHEN EXISTS (SELECT 1 FROM roster)
      THEN (SELECT min(player_id) FROM roster HAVING count(*) = 1)
      ELSE (
        SELECT min(log."userId") FROM public."EOT_GR_data" log
        WHERE log."Guild" = p_guild_code AND log."Season" = p_season
          AND log."damageType" = 'Battle' AND log."displayName" = p_player_name
        HAVING count(DISTINCT log."userId") = 1
           AND count(nullif(log."userId", '')) = count(*)
      )
    END AS player_id
  ),
  attacks AS (
    SELECT e."Name" AS name, e.rarity, e.set, e."encounterId" AS encounter,
           e."userId" AS uid, e."Guild" AS guild, e."damageDealt" AS dealt,
           (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp") AS finish
    FROM public."EOT_GR_data" e
    JOIN public.guild_config g ON e."Guild" = g.guild_code
    WHERE g.cluster_code = p_cluster_code AND e."Season" = p_season
      AND e."damageType" = 'Battle' AND e."damageDealt" > 0
      AND e.rarity IN ('Legendary','Mythic')
  ),
  target_averages AS (
    SELECT *, avg(dealt) FILTER (WHERE NOT finish)
      OVER (PARTITION BY name, rarity, set, encounter) AS baseline
    FROM attacks
  ),
  results AS (
    SELECT name, rarity, set, encounter, uid, bool_or(guild = p_guild_code) AS played_here,
      public.calc_boss_performance_pct(
        sum(dealt) FILTER (WHERE NOT finish),
        count(*) FILTER (WHERE NOT finish),
        array_agg(dealt::numeric) FILTER (WHERE finish),
        max(baseline), avg(dealt) FILTER (WHERE NOT finish)
      ) AS score
    FROM target_averages
    WHERE uid IS NOT NULL
    GROUP BY name, rarity, set, encounter, uid
  ),
  places AS (
    SELECT *, rank() OVER (target ORDER BY score DESC) AS place,
           count(*) OVER target AS participants
    FROM results WHERE score IS NOT NULL
    WINDOW target AS (PARTITION BY name, rarity, set, encounter)
  )
  SELECT concat(name, '_', rarity, '_', set), encounter, place::int, participants::int
  FROM places WHERE played_here AND uid = (SELECT player_id FROM subject);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_player_damage_by_boss_loop(p_guild_code text, p_season text, p_display_name text) RETURNS TABLE(loop_index integer, boss_display_name text, avg_damage numeric, max_damage numeric, total_damage bigint, hit_count integer, start_time timestamp with time zone, end_time timestamp with time zone, is_prime boolean, sweep_count integer, one_shot_count integer, crash_count integer, eff_avg_damage numeric)
    LANGUAGE plpgsql SECURITY INVOKER
    SET search_path = pg_catalog, public, pg_temp
    AS $$
BEGIN
  RETURN QUERY
  WITH roster AS (
    SELECT pm.player_id
    FROM public.player_mapping pm
    WHERE pm.guild_code = p_guild_code AND pm.is_current
      AND pm.display_name = p_display_name
  ),
  subject AS (
    -- The picker lists past participants too. Never combine namesakes.
    SELECT CASE WHEN EXISTS (SELECT 1 FROM roster)
      THEN (SELECT min(player_id) FROM roster HAVING count(*) = 1)
      ELSE (
        SELECT min(log."userId") FROM public."EOT_GR_data" log
        WHERE log."Guild" = p_guild_code AND log."Season" = p_season
          AND log."damageType" = 'Battle' AND log."displayName" = p_display_name
        HAVING count(DISTINCT log."userId") = 1
           AND count(nullif(log."userId", '')) = count(*)
      )
    END AS player_id
  ),
  boss_data AS (
    SELECT
      d."loopIndex",
      d."Name",
      d."damageDealt",
      d."remainingHp",
      d."maxHp",
      d."timestamp",
      d."startedOn",
      d."completedOn",
      d.rarity,
      d.set,
      d."encounterId",
      CASE
        WHEN d.rarity = 'Mythic' THEN 'M' || (COALESCE(d.set, 0) + 1)::TEXT
        ELSE 'L' || (COALESCE(d.set, 0) + 1)::TEXT
      END || ' ' || d."Name" AS display_name,
      (d."encounterId" != 0) AS is_prime_enemy
    FROM "EOT_GR_data" d
    WHERE d."Guild" = p_guild_code
      AND d."Season" = p_season
      AND d."userId" = (SELECT player_id FROM subject)
      AND d."damageType" = 'Battle'
      AND d.rarity IN ('Legendary', 'Mythic')
      AND d."loopIndex" IS NOT NULL
  )
  SELECT
    bd."loopIndex"::INTEGER AS loop_index,
    bd.display_name AS boss_display_name,
    -- avg of non-crash hits (backward-compatible)
    ROUND(AVG(bd."damageDealt") FILTER (WHERE bd."damageDealt" > 0), 0) AS avg_damage,
    -- max of non-crash hits
    MAX(bd."damageDealt") FILTER (WHERE bd."damageDealt" > 0)::NUMERIC AS max_damage,
    SUM(bd."damageDealt")::BIGINT AS total_damage,
    -- non-crash hit count (backward-compatible)
    COUNT(*) FILTER (WHERE bd."damageDealt" > 0)::INTEGER AS hit_count,
    MIN(COALESCE(bd."startedOn", bd."timestamp")) AS start_time,
    MAX(COALESCE(bd."completedOn", bd."timestamp")) AS end_time,
    bd.is_prime_enemy AS is_prime,
    -- sweep: killing blow where damage < boss max HP (boss was weakened by guild)
    COUNT(*) FILTER (
      WHERE bd."damageDealt" > 0
        AND bd."remainingHp" = 0
        AND bd."maxHp" > 0
        AND bd."damageDealt" < bd."maxHp"
    )::INTEGER AS sweep_count,
    -- one-shot: single hit dealt >= boss max HP
    COUNT(*) FILTER (
      WHERE bd."maxHp" > 0
        AND bd."damageDealt" >= bd."maxHp"
    )::INTEGER AS one_shot_count,
    -- crash: zero damage token
    COUNT(*) FILTER (WHERE bd."damageDealt" = 0)::INTEGER AS crash_count,
    -- effective avg: excludes sweeps (and crashes) — used for %AVG vs Guild calc
    ROUND(AVG(bd."damageDealt") FILTER (
      WHERE bd."damageDealt" > 0
        AND NOT (bd."remainingHp" = 0 AND bd."maxHp" > 0 AND bd."damageDealt" < bd."maxHp")
    ), 0) AS eff_avg_damage
  FROM boss_data bd
  GROUP BY bd."loopIndex", bd.display_name, bd.is_prime_enemy
  ORDER BY bd."loopIndex", bd.display_name;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
