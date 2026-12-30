-- target-db: general
-- Rollback: supabase/rollback/20261230030000_public_stats_season_totals.rollback.sql
-- The public stats refresh counted and summed every raid row each run. It now
-- keeps one total per season and recomputes only seasons that triggers marked,
-- plus all of them once a day in case a write bypassed the triggers.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Public stats season totals require the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

CREATE TABLE public.public_stats_season_totals (
  season  text,
  battles bigint NOT NULL,
  damage  numeric NOT NULL,
  CONSTRAINT public_stats_season_totals_season_key UNIQUE NULLS NOT DISTINCT (season)
);
CREATE TABLE public.public_stats_dirty (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  season text
);
-- NULL means a full recompute is due.
CREATE TABLE public.public_stats_totals_state (
  singleton    boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  last_full_at timestamptz
);
INSERT INTO public.public_stats_totals_state (singleton) VALUES (true);

ALTER TABLE public.public_stats_season_totals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_stats_dirty ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_stats_totals_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.public_stats_season_totals, public.public_stats_dirty,
  public.public_stats_totals_state FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.public_stats_season_totals TO service_role;
GRANT SELECT ON TABLE public.public_stats_dirty TO service_role;
GRANT SELECT ON TABLE public.public_stats_totals_state TO service_role;

-- Append only, so concurrent syncs never wait on each other. A mark commits
-- together with the rows it describes.
CREATE FUNCTION public.mark_public_stats_dirty() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    UPDATE public.public_stats_totals_state SET last_full_at = NULL;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.public_stats_dirty (season)
    SELECT DISTINCT n."Season" FROM new_rows AS n;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.public_stats_dirty (season)
    SELECT DISTINCT o."Season" FROM old_rows AS o;
  ELSE
    -- Only the season and the damage feed the totals.
    INSERT INTO public.public_stats_dirty (season)
    SELECT DISTINCT changed."Season"
    FROM (
      (SELECT "Season", "damageDealt" FROM old_rows
       EXCEPT ALL SELECT "Season", "damageDealt" FROM new_rows)
      UNION ALL
      (SELECT "Season", "damageDealt" FROM new_rows
       EXCEPT ALL SELECT "Season", "damageDealt" FROM old_rows)
    ) AS changed;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_public_stats_dirty()
  FROM PUBLIC, anon, authenticated, service_role;

-- An index-only scan here walks a whole (Guild, Season, damage) index, so it is
-- off: one season is read through an index that leads with "Season".
CREATE FUNCTION public.recompute_public_stats_season(p_season text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    SET enable_indexonlyscan TO off
    AS $$
BEGIN
  DELETE FROM public.public_stats_season_totals AS t
  WHERE t.season IS NOT DISTINCT FROM p_season;

  IF p_season IS NULL THEN
    INSERT INTO public.public_stats_season_totals (season, battles, damage)
    SELECT NULL, count(*), COALESCE(sum(d."damageDealt"), 0)
    FROM public."EOT_GR_data" AS d
    WHERE d."Season" IS NULL
    HAVING count(*) > 0;
  ELSE
    INSERT INTO public.public_stats_season_totals (season, battles, damage)
    SELECT p_season, count(*), COALESCE(sum(d."damageDealt"), 0)
    FROM public."EOT_GR_data" AS d
    WHERE d."Season" = p_season
    HAVING count(*) > 0;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.recompute_public_stats_season(text)
  FROM PUBLIC, anon, authenticated, service_role;

-- get_public_stats_live() with the two whole-table aggregates read from the
-- season totals. The live function stays as the exact fallback.
CREATE FUNCTION public.public_stats_from_totals() RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  WITH RECURSIVE player_names(name) AS (
    (
      SELECT "displayName"
      FROM public."EOT_GR_data"
      WHERE "displayName" IS NOT NULL
      ORDER BY "displayName"
      LIMIT 1
    )
    UNION ALL
    SELECT next_name.name
    FROM player_names AS previous_name
    CROSS JOIN LATERAL (
      SELECT "displayName" AS name
      FROM public."EOT_GR_data"
      WHERE "displayName" > previous_name.name
      ORDER BY "displayName"
      LIMIT 1
    ) AS next_name
  ), guild_names(name) AS (
    (
      SELECT "Guild"
      FROM public."EOT_GR_data"
      WHERE "Guild" IS NOT NULL
        AND "Guild" NOT IN ('EOT', 'TEST')
      ORDER BY "Guild"
      LIMIT 1
    )
    UNION ALL
    SELECT next_name.name
    FROM guild_names AS previous_name
    CROSS JOIN LATERAL (
      SELECT "Guild" AS name
      FROM public."EOT_GR_data"
      WHERE "Guild" > previous_name.name
        AND "Guild" NOT IN ('EOT', 'TEST')
      ORDER BY "Guild"
      LIMIT 1
    ) AS next_name
  )
  SELECT jsonb_build_object(
    'active_players', (SELECT count(*) FROM player_names),
    'battles_tracked', (
      SELECT COALESCE(sum(battles), 0)::bigint FROM public.public_stats_season_totals
    ),
    'guild_count', (SELECT count(*) FROM guild_names),
    'total_damage', (
      SELECT COALESCE(sum(damage), 0) FROM public.public_stats_season_totals
    ),
    'current_season', (SELECT max(season_num)::text FROM public."EOT_GR_data")
  );
$$;
REVOKE ALL ON FUNCTION public.public_stats_from_totals()
  FROM PUBLIC, anon, authenticated, service_role;

-- Seeded without blocking raid writes. last_full_at stays NULL, so the first
-- refresh after this migration recounts anything written since.
INSERT INTO public.public_stats_season_totals (season, battles, damage)
SELECT d."Season", count(*), COALESCE(sum(d."damageDealt"), 0)
FROM public."EOT_GR_data" AS d
GROUP BY d."Season";

CREATE MATERIALIZED VIEW public.mv_public_stats_new AS
  SELECT s, now() AS cached_at FROM public.public_stats_from_totals() AS s(s);
CREATE UNIQUE INDEX idx_mv_public_stats_new_cached_unique
  ON public.mv_public_stats_new (cached_at);

CREATE OR REPLACE FUNCTION public.refresh_public_stats() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_full boolean;
  v_seasons text[];
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('refresh_public_stats')) THEN
    RETURN;
  END IF;

  SELECT state.last_full_at IS NULL
      OR state.last_full_at < clock_timestamp() - interval '24 hours'
  INTO v_full
  FROM public.public_stats_totals_state AS state;

  IF COALESCE(v_full, true) THEN
    -- Marks are consumed first: a write the count below misses marks again.
    DELETE FROM public.public_stats_dirty;
    DELETE FROM public.public_stats_season_totals;
    INSERT INTO public.public_stats_season_totals (season, battles, damage)
    SELECT d."Season", count(*), COALESCE(sum(d."damageDealt"), 0)
    FROM public."EOT_GR_data" AS d
    GROUP BY d."Season";
    INSERT INTO public.public_stats_totals_state (singleton, last_full_at)
    VALUES (true, clock_timestamp())
    ON CONFLICT (singleton) DO UPDATE SET last_full_at = EXCLUDED.last_full_at;
  ELSE
    WITH claimed AS (
      DELETE FROM public.public_stats_dirty RETURNING season
    )
    SELECT array_agg(DISTINCT season) INTO v_seasons FROM claimed;

    FOR i IN 1..COALESCE(cardinality(v_seasons), 0) LOOP
      PERFORM public.recompute_public_stats_season(v_seasons[i]);
    END LOOP;
  END IF;

  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_public_stats;
END;
$$;

-- Each of these blocks raid writes until commit, which follows at once.
CREATE TRIGGER trg_eot_gr_data_public_stats_dirty_insert
  AFTER INSERT ON public."EOT_GR_data"
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_public_stats_dirty();
CREATE TRIGGER trg_eot_gr_data_public_stats_dirty_update
  AFTER UPDATE ON public."EOT_GR_data"
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_public_stats_dirty();
CREATE TRIGGER trg_eot_gr_data_public_stats_dirty_delete
  AFTER DELETE ON public."EOT_GR_data"
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_public_stats_dirty();
CREATE TRIGGER trg_eot_gr_data_public_stats_dirty_truncate
  AFTER TRUNCATE ON public."EOT_GR_data"
  FOR EACH STATEMENT EXECUTE FUNCTION public.mark_public_stats_dirty();

-- The new view takes over the old one's name and grants. Stats reads wait from
-- here to commit; if a running refresh holds the old view past 5 s, run again.
DO $swap$
DECLARE
  grant_row record;
BEGIN
  REVOKE ALL ON TABLE public.mv_public_stats_new
    FROM PUBLIC, anon, authenticated, service_role;
  FOR grant_row IN
    SELECT acl.privilege_type, role.rolname
    FROM pg_catalog.pg_class AS c
    CROSS JOIN LATERAL pg_catalog.aclexplode(c.relacl) AS acl
    JOIN pg_catalog.pg_roles AS role ON role.oid = acl.grantee
    WHERE c.oid = 'public.mv_public_stats'::regclass AND acl.grantee <> c.relowner
  LOOP
    EXECUTE format('GRANT %s ON TABLE public.mv_public_stats_new TO %I',
      grant_row.privilege_type, grant_row.rolname);
  END LOOP;
END;
$swap$;
DROP MATERIALIZED VIEW public.mv_public_stats;
ALTER MATERIALIZED VIEW public.mv_public_stats_new RENAME TO mv_public_stats;
ALTER INDEX public.idx_mv_public_stats_new_cached_unique
  RENAME TO idx_mv_public_stats_cached_unique;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230030000', 'public_stats_season_totals')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
