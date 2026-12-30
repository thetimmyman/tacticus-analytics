-- target-db: general
-- Read only the cluster's raid rows. The OR form could use the season alone and
-- filtered every guild's rows for it. Results are unchanged.
-- Rollback: supabase/rollback/20261229210000_player_cluster_standing_guild_index.rollback.sql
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
    LANGUAGE plpgsql SECURITY INVOKER
    SET search_path = pg_catalog, public, pg_temp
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
  -- Resolve cluster membership from the selected guild. Its own scores still
  -- work for a guild without a cluster. Crashes count only in the totals.
  WITH attempts AS (
    SELECT e."userId" AS uid, e."Guild" AS team, e."Name" AS target,
           e.rarity, e.set, e."damageDealt"::numeric AS dmg,
           (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp") AS sweep
    FROM public."EOT_GR_data" e
    WHERE e."Season" = p_season AND e."damageType" = 'Battle'
      AND e.rarity IN ('Legendary', 'Mythic') AND e."damageDealt" > 0
      -- One array, not OR with a subquery, so the guild list is an index condition.
      AND e."Guild" = ANY (ARRAY(
        SELECT gc.guild_code FROM public.guild_config gc
        WHERE gc.cluster_code = v_target_cluster_code AND gc.cluster_id = v_target_cluster_id
        UNION ALL SELECT p_guild_code
      ))
  ), targets AS (
    SELECT team, uid, target, rarity, set,
           sum(dmg) FILTER (WHERE NOT sweep) AS damage,
           count(*) FILTER (WHERE NOT sweep) AS hits,
           avg(dmg) FILTER (WHERE NOT sweep) AS own_avg,
           array_agg(dmg) FILTER (WHERE sweep) AS finishes
    FROM attempts
    GROUP BY team, uid, target, rarity, set
  ), benchmarks AS (
    SELECT *,
           sum(damage) OVER local_target / nullif(sum(hits) OVER local_target, 0) AS guild_avg,
           CASE WHEN v_target_cluster_code IS NOT NULL AND v_target_cluster_id IS NOT NULL
             THEN sum(damage) OVER whole_target / nullif(sum(hits) OVER whole_target, 0)
           END AS cluster_avg
    FROM targets
    WINDOW local_target AS (PARTITION BY team, target, rarity, set),
           whole_target AS (PARTITION BY target, rarity, set)
  ), target_scores AS (
    SELECT team, uid,
           public.calc_boss_performance_pct(damage, hits, finishes, guild_avg, own_avg) AS local_pct,
           public.calc_effective_battle_count(hits, finishes, guild_avg, own_avg) AS local_n,
           public.calc_boss_performance_pct(damage, hits, finishes, cluster_avg, own_avg) AS cluster_pct,
           public.calc_effective_battle_count(hits, finishes, cluster_avg, own_avg) AS cluster_n
    FROM benchmarks
  ), scores AS MATERIALIZED (
    SELECT team, uid,
           sum(local_pct * local_n) / nullif(sum(local_n), 0) AS vs_guild,
           sum(cluster_pct * cluster_n) / nullif(sum(cluster_n), 0) AS vs_cluster,
           sum(cluster_n) AS eligible
    FROM target_scores
    GROUP BY team, uid
  ), guild_positions AS (
    SELECT uid, rank() OVER (ORDER BY vs_guild DESC) AS place, count(*) OVER () AS participants
    FROM scores WHERE team = p_guild_code AND vs_guild IS NOT NULL
  ), primary_scores AS (
    -- As on the cluster leaderboard, rank only the guild with the most
    -- qualifying battles. Another guild can show a score, never this rank.
    SELECT DISTINCT ON (uid) uid, team, vs_cluster
    FROM scores WHERE vs_cluster IS NOT NULL
    ORDER BY uid, eligible DESC, vs_cluster DESC, team
  ), cluster_positions AS (
    SELECT uid, team, rank() OVER (ORDER BY vs_cluster DESC) AS place, count(*) OVER () AS participants
    FROM primary_scores
  ), totals AS (
    SELECT coalesce(sum(e."damageDealt"), 0)::bigint AS damage, count(*)::integer AS spent
    FROM public."EOT_GR_data" e
    WHERE e."userId" = p_user_id AND e."Guild" = p_guild_code
      AND e."Season" = p_season AND e."damageType" = 'Battle'
  )
  SELECT p_user_id, p_guild_code, t.damage, t.spent,
         coalesce(s.vs_guild, 0), coalesce(s.vs_cluster, 0),
         coalesce(g.place, 0)::integer, coalesce(g.participants, 0)::integer,
         coalesce(c.place, 0)::integer, coalesce(c.participants, 0)::integer
  FROM totals t
  LEFT JOIN scores s ON s.uid = p_user_id AND s.team = p_guild_code
  LEFT JOIN guild_positions g ON g.uid = s.uid
  LEFT JOIN cluster_positions c ON c.uid = s.uid AND c.team = s.team;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
