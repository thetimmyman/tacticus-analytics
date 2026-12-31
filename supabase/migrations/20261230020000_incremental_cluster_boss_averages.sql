-- target-db: general
-- Rollback: supabase/rollback/20261230020000_incremental_cluster_boss_averages.rollback.sql

-- An average depends only on the battles of its own (season, cluster), so the
-- view becomes a table and the hourly job recomputes only changed pairs, plus
-- every pair once a day. Apply away from minute 0, when the old refresh runs.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'This migration requires the General database';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TEMP TABLE published_averages ON COMMIT DROP AS
SELECT * FROM public.mv_cluster_boss_averages WITH NO DATA;

DO $copy$
BEGIN
  IF (SELECT relispopulated FROM pg_catalog.pg_class
      WHERE oid = 'public.mv_cluster_boss_averages'::regclass) THEN
    INSERT INTO published_averages SELECT * FROM public.mv_cluster_boss_averages;
  END IF;
END;
$copy$;

DROP MATERIALIZED VIEW public.mv_cluster_boss_averages;
CREATE TABLE public.mv_cluster_boss_averages (
  cluster_code character varying(20),
  "Season" text,
  boss_name text,
  "encounterId" integer,
  rarity text,
  set integer,
  cluster_avg numeric,
  battle_count bigint
);
INSERT INTO public.mv_cluster_boss_averages SELECT * FROM published_averages;

COMMENT ON TABLE public.mv_cluster_boss_averages IS
  'A table, not a materialized view: refresh_cluster_boss_averages() recomputes the (season, cluster) pairs that changed.';

CREATE UNIQUE INDEX idx_mv_cluster_boss_avg_pk
  ON public.mv_cluster_boss_averages (cluster_code, "Season", boss_name, "encounterId", rarity, set);
CREATE INDEX idx_mv_cluster_boss_avg_lookup
  ON public.mv_cluster_boss_averages (cluster_code, "Season");

-- The cluster of each guild as of the last refresh, to see guilds that moved.
CREATE TABLE public.cluster_boss_averages_guilds (
  guild_code   text PRIMARY KEY,
  cluster_code text NOT NULL
);
CREATE TABLE public.cluster_boss_averages_state (
  singleton    boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  last_full_at timestamptz NOT NULL
);

ALTER TABLE public.mv_cluster_boss_averages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cluster_boss_averages_guilds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cluster_boss_averages_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mv_cluster_boss_averages,
  public.cluster_boss_averages_guilds, public.cluster_boss_averages_state
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.cluster_boss_averages_guilds,
  public.cluster_boss_averages_state TO service_role;

-- Signed-in users could read every row of the view; the table keeps that.
GRANT SELECT ON TABLE public.mv_cluster_boss_averages TO authenticated, service_role;
CREATE POLICY cluster_boss_averages_read
  ON public.mv_cluster_boss_averages FOR SELECT TO authenticated USING (true);
DO $analytics$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'analytics_ro') THEN
    GRANT SELECT ON TABLE public.mv_cluster_boss_averages TO analytics_ro;
    CREATE POLICY cluster_boss_averages_analytics_read
      ON public.mv_cluster_boss_averages FOR SELECT TO analytics_ro USING (true);
  END IF;
END;
$analytics$;

CREATE FUNCTION public.refresh_cluster_boss_averages() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_full boolean;
  v_mark_seasons text[];
  v_mark_guilds text[];
  v_moved text[];
  v_seasons text[];
  v_clusters text[];
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('refresh_cluster_boss_averages')) THEN
    RETURN;
  END IF;

  -- Marks committed after this statement stay for the next refresh.
  WITH claimed AS (
    DELETE FROM public.raid_change_marks
    WHERE consumer = 'cluster_boss_averages'
    RETURNING season, guild_code
  )
  SELECT array_agg(c.season), array_agg(c.guild_code)
  INTO v_mark_seasons, v_mark_guilds
  FROM (SELECT DISTINCT season, guild_code FROM claimed) AS c;

  v_full := COALESCE('*' = ANY (v_mark_seasons), false) OR NOT EXISTS (
    SELECT 1 FROM public.cluster_boss_averages_state AS s
    WHERE s.last_full_at > clock_timestamp() - interval '24 hours'
  );

  -- Clusters that a guild left or joined since the last refresh.
  SELECT array_agg(DISTINCT side.cluster_code)
  INTO v_moved
  FROM public.cluster_boss_averages_guilds AS before
  FULL JOIN (
    SELECT g.guild_code, g.cluster_code::text AS cluster_code
    FROM public.guild_config AS g
    WHERE g.cluster_code IS NOT NULL
  ) AS now_in USING (guild_code)
  CROSS JOIN LATERAL (VALUES (before.cluster_code), (now_in.cluster_code)) AS side(cluster_code)
  WHERE before.cluster_code IS DISTINCT FROM now_in.cluster_code
    AND side.cluster_code IS NOT NULL;

  IF v_moved IS NOT NULL THEN
    DELETE FROM public.cluster_boss_averages_guilds;
    INSERT INTO public.cluster_boss_averages_guilds (guild_code, cluster_code)
    SELECT g.guild_code, g.cluster_code::text
    FROM public.guild_config AS g
    WHERE g.cluster_code IS NOT NULL;
  END IF;

  -- One index probe per season instead of a scan of every battle.
  WITH RECURSIVE seasons(season) AS (
    (SELECT d."Season" FROM public."EOT_GR_data" AS d
     WHERE d."Season" IS NOT NULL ORDER BY d."Season" DESC NULLS LAST LIMIT 1)
    UNION ALL
    SELECT (SELECT d."Season" FROM public."EOT_GR_data" AS d
            WHERE d."Season" < s.season ORDER BY d."Season" DESC NULLS LAST LIMIT 1)
    FROM seasons AS s
    WHERE s.season IS NOT NULL
  ),
  whole_clusters AS (
    SELECT unnest(v_moved) AS cluster_code
    UNION
    SELECT g.cluster_code::text FROM public.guild_config AS g
    WHERE v_full AND g.cluster_code IS NOT NULL
  ),
  pairs AS (
    SELECT s.season, c.cluster_code
    FROM seasons AS s CROSS JOIN whole_clusters AS c
    WHERE s.season IS NOT NULL
    UNION
    SELECT m.season, g.cluster_code::text
    FROM unnest(v_mark_seasons, v_mark_guilds) AS m(season, guild_code)
    JOIN public.guild_config AS g ON g.guild_code = m.guild_code
    WHERE g.cluster_code IS NOT NULL
    UNION
    -- A full pass also empties pairs that no longer exist.
    SELECT a."Season", a.cluster_code::text
    FROM public.mv_cluster_boss_averages AS a
    WHERE v_full
  )
  SELECT array_agg(p.season), array_agg(p.cluster_code)
  INTO v_seasons, v_clusters
  FROM pairs AS p;

  FOR i IN 1..COALESCE(cardinality(v_seasons), 0) LOOP
    DELETE FROM public.mv_cluster_boss_averages AS a
    WHERE a.cluster_code = v_clusters[i] AND a."Season" = v_seasons[i];
    INSERT INTO public.mv_cluster_boss_averages
    SELECT g.cluster_code, e."Season", e."Name", e."encounterId", e.rarity, e.set,
           avg(e."damageDealt"), count(*)
    FROM public.guild_config AS g
    JOIN public."EOT_GR_data" AS e ON e."Guild" = g.guild_code
    WHERE g.cluster_code = v_clusters[i]
      AND e."Season" = v_seasons[i]
      AND e."damageType" = 'Battle'
      AND e.rarity IN ('Legendary', 'Mythic')
      AND e."damageDealt" > 0
      AND NOT (e."remainingHp" = 0 AND e."maxHp" > 0 AND e."damageDealt" < e."maxHp")
    GROUP BY g.cluster_code, e."Season", e."Name", e."encounterId", e.rarity, e.set;
  END LOOP;

  IF v_full THEN
    INSERT INTO public.cluster_boss_averages_state (singleton, last_full_at)
    VALUES (true, clock_timestamp())
    ON CONFLICT (singleton) DO UPDATE SET last_full_at = EXCLUDED.last_full_at;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.refresh_cluster_boss_averages()
  FROM PUBLIC, anon, authenticated, service_role;

-- Same job name, so the existing hourly job is updated in place. Guarded: the
-- replay lane has no pg_cron.
DO $schedule$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron is not installed; refresh-cluster-boss-averages not scheduled';
    RETURN;
  END IF;
  EXECUTE $sql$
    SELECT cron.schedule(
      'refresh-cluster-boss-averages',
      '0 * * * *',
      'SELECT public.refresh_cluster_boss_averages();')
  $sql$;
END;
$schedule$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230020000', 'incremental_cluster_boss_averages')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
