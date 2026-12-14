-- Restore the original functions without changing their grants.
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

CREATE OR REPLACE FUNCTION public.get_player_performance_in_cluster(p_user_id text, p_guild_code text, p_cluster_code text, p_season text) RETURNS TABLE(player_name text, guild_code text, total_damage bigint, battle_count integer, vs_guild_pct numeric, vs_cluster_pct numeric, guild_rank integer, total_players_in_guild integer, cluster_rank integer, total_players_in_cluster integer)
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_target_cluster_code TEXT;
  v_target_cluster_id UUID;
  v_is_service BOOLEAN := COALESCE(
    NULLIF(
      NULLIF(current_setting('role', true), ''),
      'none'
    ),
    NULLIF(session_user, '')
  ) = 'service_role';
BEGIN
  IF NOT v_is_service
    AND NOT COALESCE(
      p_guild_code IN (
        SELECT public._pm_caller_guild_codes()
      )
      OR p_guild_code IN (
        SELECT public._pm_caller_cluster_guild_codes()
      )
      OR public._pm_caller_is_app_admin(),
      FALSE
    )
  THEN
    RETURN;
  END IF;

  SELECT gc.cluster_code, gc.cluster_id
  INTO v_target_cluster_code, v_target_cluster_id
  FROM public.guild_config AS gc
  WHERE gc.guild_code = p_guild_code
  LIMIT 1;

  RETURN QUERY
  WITH cluster_guilds AS (
    SELECT gc.guild_code
    FROM guild_config gc
    WHERE v_target_cluster_code IS NOT NULL
      AND v_target_cluster_id IS NOT NULL
      AND gc.cluster_code = v_target_cluster_code
      AND gc.cluster_id = v_target_cluster_id
  ),
  -- Reference averages: sweep-free baselines (unchanged)
  guild_averages AS (
    SELECT
      e."Name" || '_' || e.rarity AS boss_key,
      AVG(e."damageDealt") AS avg_damage
    FROM "EOT_GR_data" e
    WHERE e."Guild" = p_guild_code
      AND e."Season" = p_season
      AND e."damageType" = 'Battle'
      AND e.rarity IN ('Legendary', 'Mythic')
      AND e."damageDealt" > 0
      AND NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
    GROUP BY e."Name", e.rarity
  ),
  cluster_averages AS (
    SELECT
      e."Name" || '_' || e.rarity AS boss_key,
      AVG(e."damageDealt") AS avg_damage
    FROM "EOT_GR_data" e
    INNER JOIN cluster_guilds cg ON cg.guild_code = e."Guild"
    WHERE e."Season" = p_season
      AND e."damageType" = 'Battle'
      AND e.rarity IN ('Legendary', 'Mythic')
      AND e."damageDealt" > 0
      AND NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
    GROUP BY e."Name", e.rarity
  ),
  -- Target player's boss stats with sweep damages
  player_boss_stats AS (
    SELECT
      e."Name" || '_' || e.rarity AS boss_key,
      AVG(e."damageDealt") FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS player_avg,
      COUNT(*) FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS battle_count,
      SUM(e."damageDealt") FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS non_sweep_damage,
      array_agg(e."damageDealt"::numeric) FILTER (
        WHERE e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp"
      ) AS sweep_damages
    FROM "EOT_GR_data" e
    WHERE e."userId" = p_user_id
      AND e."Guild" = p_guild_code
      AND e."Season" = p_season
      AND e."damageType" = 'Battle'
      AND e.rarity IN ('Legendary', 'Mythic')
      AND e."damageDealt" > 0
    GROUP BY e."Name", e.rarity
  ),
  -- Target player's overall performance with sweep exception
  player_performance AS (
    SELECT
      -- vs_guild: include sweeps >= guild_avg
      SUM(
        CASE WHEN ga.avg_damage > 0 THEN
          ((
            (coalesce(pbs.non_sweep_damage, 0) + coalesce(qualifying_sweep_sum(pbs.sweep_damages, GREATEST(pbs.player_avg, ga.avg_damage)::numeric), 0))
            / nullif(coalesce(pbs.battle_count, 0) + coalesce(qualifying_sweep_count(pbs.sweep_damages, GREATEST(pbs.player_avg, ga.avg_damage)::numeric), 0), 0)
            / ga.avg_damage
          ) - 1) * 100
          * (coalesce(pbs.battle_count, 0) + coalesce(qualifying_sweep_count(pbs.sweep_damages, GREATEST(pbs.player_avg, ga.avg_damage)::numeric), 0))
        ELSE 0 END
      ) / NULLIF(SUM(
        CASE WHEN ga.avg_damage > 0
          THEN coalesce(pbs.battle_count, 0) + coalesce(qualifying_sweep_count(pbs.sweep_damages, GREATEST(pbs.player_avg, ga.avg_damage)::numeric), 0)
          ELSE 0 END
      ), 0) AS vs_guild,
      -- vs_cluster: include sweeps >= cluster_avg
      SUM(
        CASE WHEN ca.avg_damage > 0 THEN
          ((
            (coalesce(pbs.non_sweep_damage, 0) + coalesce(qualifying_sweep_sum(pbs.sweep_damages, GREATEST(pbs.player_avg, ca.avg_damage)::numeric), 0))
            / nullif(coalesce(pbs.battle_count, 0) + coalesce(qualifying_sweep_count(pbs.sweep_damages, GREATEST(pbs.player_avg, ca.avg_damage)::numeric), 0), 0)
            / ca.avg_damage
          ) - 1) * 100
          * (coalesce(pbs.battle_count, 0) + coalesce(qualifying_sweep_count(pbs.sweep_damages, GREATEST(pbs.player_avg, ca.avg_damage)::numeric), 0))
        ELSE 0 END
      ) / NULLIF(SUM(
        CASE WHEN ca.avg_damage > 0
          THEN coalesce(pbs.battle_count, 0) + coalesce(qualifying_sweep_count(pbs.sweep_damages, GREATEST(pbs.player_avg, ca.avg_damage)::numeric), 0)
          ELSE 0 END
      ), 0) AS vs_cluster
    FROM player_boss_stats pbs
    LEFT JOIN guild_averages ga ON ga.boss_key = pbs.boss_key
    LEFT JOIN cluster_averages ca ON ca.boss_key = pbs.boss_key
  ),
  -- All guild players' boss stats with sweep damages
  all_guild_players_stats AS (
    SELECT
      e."userId",
      e."Name" || '_' || e.rarity AS boss_key,
      AVG(e."damageDealt") FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS player_avg,
      COUNT(*) FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS battle_count,
      SUM(e."damageDealt") FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS non_sweep_damage,
      array_agg(e."damageDealt"::numeric) FILTER (
        WHERE e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp"
      ) AS sweep_damages
    FROM "EOT_GR_data" e
    WHERE e."Guild" = p_guild_code
      AND e."Season" = p_season
      AND e."damageType" = 'Battle'
      AND e.rarity IN ('Legendary', 'Mythic')
      AND e."damageDealt" > 0
    GROUP BY e."userId", e."Name", e.rarity
  ),
  -- All guild players' weighted performance (vs guild, with sweep exception)
  all_guild_players_weighted AS (
    SELECT
      agps."userId",
      SUM(
        CASE WHEN ga.avg_damage > 0 THEN
          ((
            (coalesce(agps.non_sweep_damage, 0) + coalesce(qualifying_sweep_sum(agps.sweep_damages, GREATEST(agps.player_avg, ga.avg_damage)::numeric), 0))
            / nullif(coalesce(agps.battle_count, 0) + coalesce(qualifying_sweep_count(agps.sweep_damages, GREATEST(agps.player_avg, ga.avg_damage)::numeric), 0), 0)
            / ga.avg_damage
          ) - 1) * 100
          * (coalesce(agps.battle_count, 0) + coalesce(qualifying_sweep_count(agps.sweep_damages, GREATEST(agps.player_avg, ga.avg_damage)::numeric), 0))
        ELSE 0 END
      ) / NULLIF(SUM(
        CASE WHEN ga.avg_damage > 0
          THEN coalesce(agps.battle_count, 0) + coalesce(qualifying_sweep_count(agps.sweep_damages, GREATEST(agps.player_avg, ga.avg_damage)::numeric), 0)
          ELSE 0 END
      ), 0) AS weighted_vs_guild
    FROM all_guild_players_stats agps
    LEFT JOIN guild_averages ga ON ga.boss_key = agps.boss_key
    GROUP BY agps."userId"
  ),
  -- Guild rankings
  guild_rankings AS (
    SELECT
      "userId",
      weighted_vs_guild,
      RANK() OVER (ORDER BY weighted_vs_guild DESC NULLS LAST) AS rank,
      COUNT(*) OVER () AS total_players
    FROM all_guild_players_weighted
    WHERE weighted_vs_guild IS NOT NULL
  ),
  -- Player's guild rank
  player_guild_rank AS (
    SELECT
      rank,
      total_players
    FROM guild_rankings
    WHERE "userId" = p_user_id
  ),
  -- All cluster players' boss stats with sweep damages
  all_cluster_players_stats AS (
    SELECT
      e."userId",
      e."Guild",
      e."Name" || '_' || e.rarity AS boss_key,
      AVG(e."damageDealt") FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS player_avg,
      COUNT(*) FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS battle_count,
      SUM(e."damageDealt") FILTER (
        WHERE NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
      ) AS non_sweep_damage,
      array_agg(e."damageDealt"::numeric) FILTER (
        WHERE e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp"
      ) AS sweep_damages
    FROM "EOT_GR_data" e
    INNER JOIN cluster_guilds cg ON cg.guild_code = e."Guild"
    WHERE e."Season" = p_season
      AND e."damageType" = 'Battle'
      AND e.rarity IN ('Legendary', 'Mythic')
      AND e."damageDealt" > 0
    GROUP BY e."userId", e."Guild", e."Name", e.rarity
  ),
  -- All cluster players' weighted performance (vs cluster, with sweep exception)
  all_cluster_players_weighted AS (
    SELECT
      acps."userId",
      acps."Guild",
      SUM(
        CASE WHEN ca.avg_damage > 0 THEN
          ((
            (coalesce(acps.non_sweep_damage, 0) + coalesce(qualifying_sweep_sum(acps.sweep_damages, GREATEST(acps.player_avg, ca.avg_damage)::numeric), 0))
            / nullif(coalesce(acps.battle_count, 0) + coalesce(qualifying_sweep_count(acps.sweep_damages, GREATEST(acps.player_avg, ca.avg_damage)::numeric), 0), 0)
            / ca.avg_damage
          ) - 1) * 100
          * (coalesce(acps.battle_count, 0) + coalesce(qualifying_sweep_count(acps.sweep_damages, GREATEST(acps.player_avg, ca.avg_damage)::numeric), 0))
        ELSE 0 END
      ) / NULLIF(SUM(
        CASE WHEN ca.avg_damage > 0
          THEN coalesce(acps.battle_count, 0) + coalesce(qualifying_sweep_count(acps.sweep_damages, GREATEST(acps.player_avg, ca.avg_damage)::numeric), 0)
          ELSE 0 END
      ), 0) AS weighted_vs_cluster
    FROM all_cluster_players_stats acps
    LEFT JOIN cluster_averages ca ON ca.boss_key = acps.boss_key
    GROUP BY acps."userId", acps."Guild"
  ),
  -- Cluster rankings
  cluster_rankings AS (
    SELECT
      "userId",
      "Guild",
      weighted_vs_cluster,
      RANK() OVER (ORDER BY weighted_vs_cluster DESC NULLS LAST) AS rank,
      COUNT(*) OVER () AS total_players
    FROM all_cluster_players_weighted
    WHERE weighted_vs_cluster IS NOT NULL
  ),
  -- Player's cluster rank
  player_cluster_rank AS (
    SELECT
      rank,
      total_players
    FROM cluster_rankings
    WHERE "userId" = p_user_id AND "Guild" = p_guild_code
  )
  SELECT
    p_user_id,
    p_guild_code,
    (SELECT COALESCE(SUM("damageDealt"), 0) FROM "EOT_GR_data"
     WHERE "userId" = p_user_id
       AND "Guild" = p_guild_code
       AND "Season" = p_season
       AND "damageType" = 'Battle')::BIGINT AS total_damage,
    (SELECT COUNT(*) FROM "EOT_GR_data"
     WHERE "userId" = p_user_id
       AND "Guild" = p_guild_code
       AND "Season" = p_season
       AND "damageType" = 'Battle')::INTEGER AS battle_count,
    COALESCE((SELECT vs_guild FROM player_performance), 0)::NUMERIC AS vs_guild_pct,
    COALESCE((SELECT vs_cluster FROM player_performance), 0)::NUMERIC AS vs_cluster_pct,
    COALESCE((SELECT rank FROM player_guild_rank), 0)::INTEGER AS guild_rank,
    COALESCE((SELECT total_players FROM player_guild_rank), 0)::INTEGER AS total_players_in_guild,
    COALESCE((SELECT rank FROM player_cluster_rank), 0)::INTEGER AS cluster_rank,
    COALESCE((SELECT total_players FROM player_cluster_rank), 0)::INTEGER AS total_players_in_cluster;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
