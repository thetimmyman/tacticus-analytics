-- Total each player's raid rows before joining guild and cluster names. The
-- result is unchanged.
-- target-db: general
-- Rollback: supabase/rollback/20261230060000_global_leaderboard_totals_first.rollback.sql
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'The global leaderboard requires the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE OR REPLACE FUNCTION public.get_public_global_leaderboard(p_limit integer DEFAULT 10)
 RETURNS TABLE(rank bigint, display_name text, guild_display_name text, cluster_display_name text, battle_count bigint, total_damage numeric, avg_damage numeric, max_damage bigint, performance_score numeric, is_obfuscated boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH current_season AS (
    -- season_num, NOT max("Season"): the latter is text and lexicographic.
    SELECT max(e.season_num) AS season_num FROM public."EOT_GR_data" e
  ),
  -- Aggregate before joining: sorting raid rows widened by guild and cluster
  -- columns spilled to disk. Both joins are on unique keys.
  totals AS (
    SELECT
      e."displayName"                                        AS display_name,
      e."Guild"                                              AS guild_code,
      e.cluster_code,
      count(*)                                               AS battle_count,
      sum(e."damageDealt")                                   AS total_damage,
      round(avg(e."damageDealt"), 0)                         AS avg_damage,
      max(e."damageDealt")                                   AS max_damage
    FROM public."EOT_GR_data" e
    CROSS JOIN current_season cs
    WHERE e.season_num = cs.season_num
      AND e."damageDealt" > 0
    GROUP BY e."displayName", e."Guild", e.cluster_code
  ),
  visible AS (
    SELECT
      t.display_name,
      t.guild_code,
      gc.display_name                                        AS guild_display_name,
      COALESCE(c.display_name, 'Independent'::varchar)       AS cluster_display_name,
      t.battle_count,
      t.total_damage,
      t.avg_damage,
      t.max_damage,
      COALESCE(gc.explore_privacy_mode, '["public"]'::jsonb) AS modes
    FROM totals t
    LEFT JOIN public.guild_config gc ON gc.guild_code = t.guild_code
    LEFT JOIN public.clusters c ON c.cluster_code::text = t.cluster_code::text
    WHERE NOT (COALESCE(gc.explore_privacy_mode, '["public"]'::jsonb) ? 'hide_all')
  ),
  -- ONE draw per obfuscating guild, from the explore view's helper, on the
  -- guild's own snapshot total, with the seed expression copied verbatim from
  -- public.public_guild_snapshots_explore. factor is therefore identical to
  -- that view's o.factor, and the two surfaces agree by construction.
  guild_factor AS (
    SELECT
      s.guild_code,
      CASE
        WHEN COALESCE(s.total_damage, 0) > 0
          THEN internal.explore_obfuscate_amount(
                 COALESCE(s.total_damage, 0)::numeric, m.pct,
                 s.guild_code || '|' || s.season::text || '|row')::numeric
               / s.total_damage::numeric
        -- The view's own fallback: a row that obfuscates but has no total
        -- still needs a factor. Same seed, so it is the same draw.
        ELSE internal.explore_obfuscate_amount(
               1000000000::numeric, m.pct,
               s.guild_code || '|' || s.season::text || '|row')::numeric
             / 1000000000::numeric
      END AS factor
    FROM public.public_guild_snapshots s
    CROSS JOIN current_season cs
    CROSS JOIN LATERAL (
      SELECT
        CASE
          WHEN jsonb_typeof(s.explore_privacy_mode) = 'array' THEN s.explore_privacy_mode
          WHEN jsonb_typeof(s.explore_privacy_mode) = 'string'
            THEN jsonb_build_array(s.explore_privacy_mode)
          ELSE '["public"]'::jsonb
        END AS modes,
        least(30, greatest(1,
          round(COALESCE(s.explore_obfuscation_percent, 10)::numeric)::int)) AS pct
    ) m
    WHERE s.season = cs.season_num
      AND m.modes @> '["obfuscate_values"]'::jsonb
  ),
  served AS (
    SELECT
      CASE WHEN v.modes ? 'hide_players' THEN 'Anonymous Warrior' ELSE v.display_name END AS display_name,
      v.guild_display_name,
      v.cluster_display_name,
      v.battle_count,
      -- The FLAG decides, and the factor's absence is not the flag.
      -- guild_config is the switch the guild actually operates; the snapshot
      -- row is included so a guild the snapshot flags is covered too, whichever
      -- of the two is ahead during a refresh. A row that is flagged and has no
      -- factor is served NULL below rather than the truth.
      (v.modes ? 'obfuscate_values' OR f.guild_code IS NOT NULL) AS is_obfuscated,
      CASE WHEN NOT (v.modes ? 'obfuscate_values' OR f.guild_code IS NOT NULL)
             THEN v.total_damage
           WHEN f.factor IS NULL THEN NULL::numeric
           ELSE GREATEST(round(v.total_damage * f.factor), 0::numeric) END AS total_damage,
      CASE WHEN NOT (v.modes ? 'obfuscate_values' OR f.guild_code IS NOT NULL)
             THEN v.avg_damage
           WHEN f.factor IS NULL THEN NULL::numeric
           ELSE GREATEST(round(v.avg_damage * f.factor), 0::numeric) END AS avg_damage,
      CASE WHEN NOT (v.modes ? 'obfuscate_values' OR f.guild_code IS NOT NULL)
             THEN v.max_damage
           WHEN f.factor IS NULL THEN NULL::bigint
           ELSE GREATEST(round(v.max_damage::numeric * f.factor), 0::numeric)::bigint END AS max_damage
    FROM visible v
    LEFT JOIN guild_factor f ON f.guild_code = v.guild_code
  ),
  scored AS (
    -- Computed from the SERVED amounts. Computing it from the true
    -- ones, as this did, made the score a sharper oracle than the served
    -- total itself.
    SELECT s.*,
      round(
          s.total_damage  / NULLIF(max(s.total_damage)  OVER (), 0::numeric) * 60::numeric
        + s.avg_damage    / NULLIF(max(s.avg_damage)    OVER (), 0::numeric) * 30::numeric
        + s.battle_count::numeric
                          / NULLIF(max(s.battle_count)  OVER (), 0)::numeric * 10::numeric
      , 1) AS performance_score
    FROM served s
  )
  SELECT
    -- The ordering key is the served total. Ranking on the true one
    -- bracketed every obfuscated row between its unobfuscated neighbours and
    -- gave away the exact ordering the obfuscation is meant to blur.
    row_number() OVER (ORDER BY m.total_damage DESC NULLS LAST) AS rank,
    m.display_name,
    m.guild_display_name,
    m.cluster_display_name::text AS cluster_display_name,
    m.battle_count,
    m.total_damage,
    m.avg_damage,
    m.max_damage,
    m.performance_score,
    m.is_obfuscated
  FROM scored m
  ORDER BY m.total_damage DESC NULLS LAST
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 25);
$function$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230060000', 'global_leaderboard_totals_first')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
