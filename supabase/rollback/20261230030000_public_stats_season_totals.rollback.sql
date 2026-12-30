-- Restores the view that counts every raid row on each refresh. It is built
-- first, under another name, so stats stay readable until the swap at the end.
-- If a running refresh holds the old view past 5 s, nothing changes: run again.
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

CREATE MATERIALIZED VIEW public.mv_public_stats_restored AS
  SELECT s, now() AS cached_at FROM public.get_public_stats_live() AS s(s);
CREATE UNIQUE INDEX idx_mv_public_stats_restored_cached_unique
  ON public.mv_public_stats_restored (cached_at);

CREATE OR REPLACE FUNCTION public.refresh_public_stats() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_public_stats;
END;
$$;

DROP TRIGGER IF EXISTS trg_eot_gr_data_public_stats_dirty_insert ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_public_stats_dirty_update ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_public_stats_dirty_delete ON public."EOT_GR_data";
DROP TRIGGER IF EXISTS trg_eot_gr_data_public_stats_dirty_truncate ON public."EOT_GR_data";

DO $swap$
DECLARE
  grant_row record;
BEGIN
  REVOKE ALL ON TABLE public.mv_public_stats_restored
    FROM PUBLIC, anon, authenticated, service_role;
  FOR grant_row IN
    SELECT acl.privilege_type, role.rolname
    FROM pg_catalog.pg_class AS c
    CROSS JOIN LATERAL pg_catalog.aclexplode(c.relacl) AS acl
    JOIN pg_catalog.pg_roles AS role ON role.oid = acl.grantee
    WHERE c.oid = 'public.mv_public_stats'::regclass AND acl.grantee <> c.relowner
  LOOP
    EXECUTE format('GRANT %s ON TABLE public.mv_public_stats_restored TO %I',
      grant_row.privilege_type, grant_row.rolname);
  END LOOP;
END;
$swap$;
DROP MATERIALIZED VIEW public.mv_public_stats;
ALTER MATERIALIZED VIEW public.mv_public_stats_restored RENAME TO mv_public_stats;
ALTER INDEX public.idx_mv_public_stats_restored_cached_unique
  RENAME TO idx_mv_public_stats_cached_unique;

DROP FUNCTION public.public_stats_from_totals();
DROP FUNCTION public.recompute_public_stats_season(text);
DROP FUNCTION public.mark_public_stats_dirty();
DROP TABLE public.public_stats_dirty;
DROP TABLE public.public_stats_season_totals;
DROP TABLE public.public_stats_totals_state;

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261230030000' AND name = 'public_stats_season_totals';

NOTIFY pgrst, 'reload schema';
COMMIT;
