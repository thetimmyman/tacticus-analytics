-- target-db: general
-- Rollback: supabase/rollback/20261230000000_incremental_cluster_season_rankings.rollback.sql
-- A rank depends only on the battles of its own (season, cluster), so the view
-- becomes a table: triggers mark changed pairs and the refresh recomputes only
-- those, plus every pair once a day in case a write bypassed the triggers.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Incremental cluster rankings require the General database';
  END IF;
END;
$guard$;

-- Wait out a refresh that is already running and keep new ones away. Callers
-- use pg_try_advisory_xact_lock, so they return at once instead of queueing.
SET LOCAL lock_timeout = '5min';
SET LOCAL statement_timeout = '6min';
SELECT pg_advisory_xact_lock(hashtext('refresh_cluster_rankings'));
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE public.cluster_rankings_dirty (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  season       text NOT NULL,
  cluster_code text NOT NULL
);
ALTER TABLE public.cluster_rankings_dirty ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cluster_rankings_dirty
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.cluster_rankings_dirty TO service_role;

-- Append only, so concurrent syncs of one cluster never wait on each other.
-- A mark commits together with the rows it describes.
CREATE FUNCTION public.mark_cluster_rankings_dirty() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    -- The next refresh recomputes every pair, which empties the table.
    UPDATE public.cluster_rankings_refresh_state SET last_full_at = NULL;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.cluster_rankings_dirty (season, cluster_code)
    SELECT DISTINCT n."Season", n.cluster_code::text
    FROM new_rows AS n
    WHERE n."Season" IS NOT NULL AND n.cluster_code IS NOT NULL
      AND n."damageType" = 'Battle' AND n.rarity IN ('Legendary', 'Mythic')
      AND n."damageDealt" > 0;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.cluster_rankings_dirty (season, cluster_code)
    SELECT DISTINCT o."Season", o.cluster_code::text
    FROM old_rows AS o
    WHERE o."Season" IS NOT NULL AND o.cluster_code IS NOT NULL
      AND o."damageType" = 'Battle' AND o.rarity IN ('Legendary', 'Mythic')
      AND o."damageDealt" > 0;
  ELSE
    -- Syncs upsert rows that have not changed. Only a difference in the
    -- columns the ranking reads marks a pair.
    WITH old_input AS (
      SELECT "Season", cluster_code, "userId", "Guild", "displayName",
             "damageDealt", "Name", rarity, "remainingHp", "maxHp"
      FROM old_rows
      WHERE "Season" IS NOT NULL AND cluster_code IS NOT NULL
        AND "damageType" = 'Battle' AND rarity IN ('Legendary', 'Mythic')
        AND "damageDealt" > 0
    ), new_input AS (
      SELECT "Season", cluster_code, "userId", "Guild", "displayName",
             "damageDealt", "Name", rarity, "remainingHp", "maxHp"
      FROM new_rows
      WHERE "Season" IS NOT NULL AND cluster_code IS NOT NULL
        AND "damageType" = 'Battle' AND rarity IN ('Legendary', 'Mythic')
        AND "damageDealt" > 0
    )
    INSERT INTO public.cluster_rankings_dirty (season, cluster_code)
    SELECT DISTINCT changed."Season", changed.cluster_code::text
    FROM (
      (SELECT * FROM old_input EXCEPT ALL SELECT * FROM new_input)
      UNION ALL
      (SELECT * FROM new_input EXCEPT ALL SELECT * FROM old_input)
    ) AS changed;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_cluster_rankings_dirty()
  FROM PUBLIC, anon, authenticated, service_role;

-- The former materialized view query, limited to one (season, cluster).
CREATE FUNCTION public.cluster_season_ranking_rows(p_season text, p_cluster_code text)
RETURNS TABLE (
  season text,
  cluster_code character varying,
  stable_key text,
  display_name text,
  guild text,
  percent_vs_cluster numeric,
  battle_count integer,
  season_rank integer
)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  WITH filtered_battles AS (
    SELECT
      d."Season",
      d.cluster_code,
      COALESCE(d."userId", d."Guild" || '::' || LOWER(TRIM(d."displayName"))) AS stable_key,
      d."displayName",
      d."Guild",
      d."damageDealt",
      d."Name" || '_' || d.rarity AS boss_key
    FROM public."EOT_GR_data" AS d
    WHERE d."Season" = p_season
      AND d.cluster_code = p_cluster_code
      AND d."damageType" = 'Battle'
      AND d.rarity IN ('Legendary', 'Mythic')
      AND d."damageDealt" > 0
      AND NOT (d."remainingHp" = 0 AND d."maxHp" > 0 AND d."damageDealt" < d."maxHp")
  ),
  boss_averages AS (
    SELECT fb.boss_key, AVG(fb."damageDealt") AS cluster_avg
    FROM filtered_battles AS fb
    GROUP BY fb.boss_key
  ),
  player_boss_stats AS (
    SELECT
      fb."Season",
      fb.cluster_code,
      fb.stable_key,
      fb."displayName",
      fb."Guild",
      fb.boss_key,
      AVG(fb."damageDealt") AS player_avg,
      COUNT(*) AS battle_count
    FROM filtered_battles AS fb
    GROUP BY fb."Season", fb.cluster_code, fb.stable_key, fb."displayName", fb."Guild", fb.boss_key
  ),
  player_performance AS (
    SELECT
      pbs."Season",
      pbs.cluster_code,
      pbs.stable_key,
      pbs."displayName",
      pbs."Guild",
      SUM(((pbs.player_avg / NULLIF(ba.cluster_avg, 0)) - 1) * 100 * pbs.battle_count)
        / NULLIF(SUM(pbs.battle_count), 0) AS percent_vs_cluster,
      SUM(pbs.battle_count) AS total_battles
    FROM player_boss_stats AS pbs
    JOIN boss_averages AS ba ON ba.boss_key = pbs.boss_key
    GROUP BY pbs."Season", pbs.cluster_code, pbs.stable_key, pbs."displayName", pbs."Guild"
    HAVING SUM(pbs.battle_count) > 0
  ),
  player_primary AS (
    SELECT DISTINCT ON (pp."Season", pp.cluster_code, pp.stable_key) pp.*
    FROM player_performance AS pp
    ORDER BY pp."Season", pp.cluster_code, pp.stable_key,
      pp.total_battles DESC, pp.percent_vs_cluster DESC NULLS LAST,
      pp."Guild", pp."displayName"
  ),
  player_rank AS (
    SELECT
      pp.stable_key,
      pp."Guild",
      pp."displayName",
      ROW_NUMBER() OVER (
        ORDER BY pp.percent_vs_cluster DESC NULLS LAST, pp.stable_key
      )::integer AS assigned_rank
    FROM player_primary AS pp
  )
  SELECT
    pp."Season",
    pp.cluster_code,
    pp.stable_key,
    pp."displayName",
    pp."Guild",
    ROUND(pp.percent_vs_cluster, 2),
    pp.total_battles::integer,
    pr.assigned_rank
  FROM player_performance AS pp
  LEFT JOIN player_rank AS pr
    ON pr.stable_key = pp.stable_key
    AND pr."Guild" = pp."Guild"
    AND pr."displayName" IS NOT DISTINCT FROM pp."displayName";
$$;
REVOKE ALL ON FUNCTION public.cluster_season_ranking_rows(text, text)
  FROM PUBLIC, anon, authenticated, service_role;

-- NULL means a full recompute is due, so the first refresh after this migration
-- also picks up anything written since the view was last refreshed.
ALTER TABLE public.cluster_rankings_refresh_state
  ADD COLUMN last_full_at timestamptz;

-- Blocks raid writes until commit, which follows within seconds.
CREATE TRIGGER trg_eot_gr_data_rankings_dirty_insert
  AFTER INSERT ON public."EOT_GR_data"
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_cluster_rankings_dirty();
CREATE TRIGGER trg_eot_gr_data_rankings_dirty_update
  AFTER UPDATE ON public."EOT_GR_data"
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_cluster_rankings_dirty();
CREATE TRIGGER trg_eot_gr_data_rankings_dirty_delete
  AFTER DELETE ON public."EOT_GR_data"
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_cluster_rankings_dirty();
CREATE TRIGGER trg_eot_gr_data_rankings_dirty_truncate
  AFTER TRUNCATE ON public."EOT_GR_data"
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_cluster_rankings_dirty();

CREATE TEMP TABLE published_rankings (
  season text,
  cluster_code character varying(20),
  stable_key text,
  display_name text,
  guild text,
  percent_vs_cluster numeric,
  battle_count integer,
  season_rank integer
) ON COMMIT DROP;

DO $copy$
BEGIN
  IF (SELECT relispopulated FROM pg_catalog.pg_class
      WHERE oid = 'public.mv_cluster_season_rankings'::regclass) THEN
    INSERT INTO published_rankings
    SELECT season, cluster_code, stable_key, display_name, guild,
           percent_vs_cluster, battle_count, season_rank
    FROM public.mv_cluster_season_rankings;
  END IF;
END;
$copy$;

DROP MATERIALIZED VIEW public.mv_cluster_season_rankings;
CREATE TABLE public.mv_cluster_season_rankings (
  season text,
  cluster_code character varying(20),
  stable_key text,
  display_name text,
  guild text,
  percent_vs_cluster numeric,
  battle_count integer,
  season_rank integer
);
INSERT INTO public.mv_cluster_season_rankings SELECT * FROM published_rankings;

COMMENT ON TABLE public.mv_cluster_season_rankings IS
  'A table, not a materialized view: refresh_cluster_rankings() recomputes the (season, cluster) pairs listed in cluster_rankings_dirty.';

CREATE UNIQUE INDEX idx_mv_cluster_season_rankings_unique
  ON public.mv_cluster_season_rankings (cluster_code, season, stable_key, guild, display_name);
CREATE INDEX idx_mv_cluster_rankings_lookup
  ON public.mv_cluster_season_rankings (cluster_code, season);

ALTER TABLE public.mv_cluster_season_rankings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mv_cluster_season_rankings
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.mv_cluster_season_rankings TO service_role;

-- The read-only analytics role could read the view; keep that where it exists.
DO $analytics$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'analytics_ro') THEN
    GRANT SELECT ON TABLE public.mv_cluster_season_rankings TO analytics_ro;
    CREATE POLICY cluster_season_rankings_analytics_read
      ON public.mv_cluster_season_rankings FOR SELECT TO analytics_ro USING (true);
  END IF;
END;
$analytics$;

CREATE OR REPLACE FUNCTION public.refresh_cluster_rankings() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_last_refreshed_at timestamptz;
  v_last_full_at timestamptz;
  v_full boolean;
  v_seasons text[];
  v_clusters text[];
BEGIN
  -- Do not queue PostgREST connections behind a refresh already in progress.
  IF NOT pg_try_advisory_xact_lock(
    hashtext('refresh_cluster_rankings')
  ) THEN
    RETURN;
  END IF;

  SELECT state.last_refreshed_at, state.last_full_at
  INTO v_last_refreshed_at, v_last_full_at
  FROM public.cluster_rankings_refresh_state AS state
  WHERE state.singleton;

  -- Every caller shares this durable window, including Edge Runtime replicas
  -- that cannot share the Next.js Redis/app-cache acquisition.
  IF v_last_refreshed_at IS NOT NULL
     AND v_last_refreshed_at >= clock_timestamp() - interval '15 minutes' THEN
    RETURN;
  END IF;

  v_full := v_last_full_at IS NULL
    OR v_last_full_at < clock_timestamp() - interval '24 hours';

  IF v_full THEN
    -- Pairs already in the table are included so that vanished ones empty out.
    INSERT INTO public.cluster_rankings_dirty (season, cluster_code)
    SELECT d."Season", d.cluster_code::text
    FROM public."EOT_GR_data" AS d
    WHERE d."Season" IS NOT NULL AND d.cluster_code IS NOT NULL
      AND d.rarity IN ('Legendary', 'Mythic') AND d."damageDealt" > 0
    GROUP BY 1, 2
    UNION
    SELECT r.season, r.cluster_code::text
    FROM public.mv_cluster_season_rankings AS r;
  END IF;

  -- Marks committed after this statement stay for the next refresh.
  WITH claimed AS (
    DELETE FROM public.cluster_rankings_dirty
    RETURNING season, cluster_code
  )
  SELECT array_agg(pair.season), array_agg(pair.cluster_code)
  INTO v_seasons, v_clusters
  FROM (SELECT DISTINCT season, cluster_code FROM claimed) AS pair;

  FOR i IN 1..COALESCE(cardinality(v_seasons), 0) LOOP
    DELETE FROM public.mv_cluster_season_rankings AS r
    WHERE r.cluster_code = v_clusters[i] AND r.season = v_seasons[i];
    INSERT INTO public.mv_cluster_season_rankings
    SELECT * FROM public.cluster_season_ranking_rows(v_seasons[i], v_clusters[i]);
  END LOOP;

  INSERT INTO public.cluster_rankings_refresh_state (
    singleton,
    last_refreshed_at,
    last_full_at
  ) VALUES (
    true,
    clock_timestamp(),
    clock_timestamp()
  )
  ON CONFLICT (singleton) DO UPDATE
  SET last_refreshed_at = EXCLUDED.last_refreshed_at,
      last_full_at = CASE
        WHEN v_full THEN EXCLUDED.last_full_at
        ELSE cluster_rankings_refresh_state.last_full_at
      END;
END;
$$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230000000', 'incremental_cluster_season_rankings')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
