-- Restores the materialized view and the full refresh. The view is built first,
-- under another name, so rankings stay readable and raid writes continue. The
-- swap at the end briefly blocks raid reads and writes; if a longer query holds
-- the raid table, it stops after 5 s with nothing changed. Run it again then.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Incremental cluster rankings require the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5min';
SELECT pg_advisory_xact_lock(hashtext('refresh_cluster_rankings'));
SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '10min';

CREATE MATERIALIZED VIEW public.mv_cluster_season_rankings_restored AS
WITH filtered_battles AS (
  SELECT d."Season",
         d.cluster_code,
         COALESCE(d."userId", ((d."Guild" || '::'::text) || lower(TRIM(BOTH FROM d."displayName")))) AS stable_key,
         d."displayName",
         d."Guild",
         d."damageDealt",
         ((d."Name" || '_'::text) || d.rarity) AS boss_key
    FROM public."EOT_GR_data" d
   WHERE ((d."damageType" = 'Battle'::text)
      AND (d.rarity = ANY (ARRAY['Legendary'::text, 'Mythic'::text]))
      AND (d."damageDealt" > 0)
      AND (d.cluster_code IS NOT NULL)
      AND (NOT ((d."remainingHp" = 0) AND (d."maxHp" > 0) AND (d."damageDealt" < d."maxHp"))))
), boss_averages AS (
  SELECT filtered_battles."Season",
         filtered_battles.cluster_code,
         filtered_battles.boss_key,
         avg(filtered_battles."damageDealt") AS cluster_avg
    FROM filtered_battles
   GROUP BY filtered_battles."Season", filtered_battles.cluster_code, filtered_battles.boss_key
), player_boss_stats AS (
  SELECT fb."Season",
         fb.cluster_code,
         fb.stable_key,
         fb."displayName",
         fb."Guild",
         fb.boss_key,
         avg(fb."damageDealt") AS player_avg,
         count(*) AS battle_count
    FROM filtered_battles fb
   GROUP BY fb."Season", fb.cluster_code, fb.stable_key, fb."displayName", fb."Guild", fb.boss_key
), player_performance AS (
  SELECT pbs."Season",
         pbs.cluster_code,
         pbs.stable_key,
         pbs."displayName",
         pbs."Guild",
         (sum(((((pbs.player_avg / NULLIF(ba.cluster_avg, (0)::numeric)) - (1)::numeric) * (100)::numeric) * (pbs.battle_count)::numeric)) / NULLIF(sum(pbs.battle_count), (0)::numeric)) AS percent_vs_cluster,
         sum(pbs.battle_count) AS total_battles
    FROM (player_boss_stats pbs
      JOIN boss_averages ba ON (((ba.boss_key = pbs.boss_key) AND (ba."Season" = pbs."Season") AND ((ba.cluster_code)::text = (pbs.cluster_code)::text))))
   GROUP BY pbs."Season", pbs.cluster_code, pbs.stable_key, pbs."displayName", pbs."Guild"
  HAVING (sum(pbs.battle_count) > (0)::numeric)
), player_primary AS (
  SELECT DISTINCT ON (pp."Season", pp.cluster_code, pp.stable_key) pp.*
    FROM player_performance pp
   ORDER BY pp."Season", pp.cluster_code, pp.stable_key, pp.total_battles DESC,
            pp.percent_vs_cluster DESC NULLS LAST, pp."Guild", pp."displayName"
), player_rank AS (
  SELECT pp."Season", pp.cluster_code, pp.stable_key, pp."Guild", pp."displayName",
         (row_number() OVER (
           PARTITION BY pp."Season", pp.cluster_code
           ORDER BY pp.percent_vs_cluster DESC NULLS LAST, pp.stable_key
         ))::integer AS assigned_rank
    FROM player_primary pp
)
SELECT pp."Season" AS season,
       pp.cluster_code,
       pp.stable_key,
       pp."displayName" AS display_name,
       pp."Guild" AS guild,
       round(pp.percent_vs_cluster, 2) AS percent_vs_cluster,
       (pp.total_battles)::integer AS battle_count,
       pr.assigned_rank AS season_rank
  FROM player_performance pp
  LEFT JOIN player_rank pr
    ON pr."Season" = pp."Season"
   AND pr.cluster_code = pp.cluster_code
   AND pr.stable_key = pp.stable_key
   AND pr."Guild" = pp."Guild"
   AND pr."displayName" IS NOT DISTINCT FROM pp."displayName"
WITH DATA;

DROP TABLE public.mv_cluster_season_rankings;
ALTER MATERIALIZED VIEW public.mv_cluster_season_rankings_restored
  RENAME TO mv_cluster_season_rankings;

CREATE UNIQUE INDEX idx_mv_cluster_season_rankings_unique
  ON public.mv_cluster_season_rankings (cluster_code, season, stable_key, guild, display_name);
CREATE INDEX idx_mv_cluster_rankings_lookup
  ON public.mv_cluster_season_rankings USING btree (cluster_code, season);

REVOKE ALL ON TABLE public.mv_cluster_season_rankings
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.mv_cluster_season_rankings TO service_role;
DO $analytics$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'analytics_ro') THEN
    GRANT SELECT ON TABLE public.mv_cluster_season_rankings TO analytics_ro;
  END IF;
END;
$analytics$;

CREATE OR REPLACE FUNCTION public.refresh_cluster_rankings() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_last_refreshed_at timestamptz;
BEGIN
  -- Do not queue PostgREST connections behind a refresh already in progress.
  IF NOT pg_try_advisory_xact_lock(
    hashtext('refresh_cluster_rankings')
  ) THEN
    RETURN;
  END IF;

  SELECT state.last_refreshed_at
  INTO v_last_refreshed_at
  FROM public.cluster_rankings_refresh_state AS state
  WHERE state.singleton;

  -- Every caller shares this durable window, including Edge Runtime replicas
  -- that cannot share the Next.js Redis/app-cache acquisition.
  IF v_last_refreshed_at IS NOT NULL
     AND v_last_refreshed_at >= clock_timestamp() - interval '15 minutes' THEN
    RETURN;
  END IF;

  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_cluster_season_rankings;

  INSERT INTO public.cluster_rankings_refresh_state (
    singleton,
    last_refreshed_at
  ) VALUES (
    true,
    clock_timestamp()
  )
  ON CONFLICT (singleton) DO UPDATE
  SET last_refreshed_at = EXCLUDED.last_refreshed_at;
END;
$$;

DROP TRIGGER IF EXISTS trg_eot_gr_data_rankings_dirty_insert ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_rankings_dirty_update ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_rankings_dirty_delete ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_rankings_dirty_truncate ON public."EOT_GR_data";

DROP FUNCTION public.cluster_season_ranking_rows(text, text);
DROP FUNCTION public.mark_cluster_rankings_dirty();
DROP TABLE public.cluster_rankings_dirty;
ALTER TABLE public.cluster_rankings_refresh_state DROP COLUMN last_full_at;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261230000000' AND name = 'incremental_cluster_season_rankings';

NOTIFY pgrst, 'reload schema';
COMMIT;
