-- target-db: general
-- Restores the materialized view and the hourly full refresh. The view is built
-- first, under another name, so the averages stay readable meanwhile.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'This migration requires the General database';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10min';
SELECT pg_advisory_xact_lock(hashtext('refresh_cluster_boss_averages'));

CREATE MATERIALIZED VIEW public.mv_cluster_boss_averages_restored AS
 SELECT gc.cluster_code,
    e."Season",
    e."Name" AS boss_name,
    e."encounterId",
    e.rarity,
    e.set,
    avg(e."damageDealt") AS cluster_avg,
    count(*) AS battle_count
   FROM (public."EOT_GR_data" e
     JOIN public.guild_config gc ON ((gc.guild_code = e."Guild")))
  WHERE ((e."damageType" = 'Battle'::text) AND (e.rarity = ANY (ARRAY['Legendary'::text, 'Mythic'::text])) AND (e."damageDealt" > 0) AND (NOT ((e."remainingHp" = 0) AND (e."maxHp" > 0) AND (e."damageDealt" < e."maxHp"))) AND (gc.cluster_code IS NOT NULL))
  GROUP BY gc.cluster_code, e."Season", e."Name", e."encounterId", e.rarity, e.set
  WITH DATA;

DROP TABLE public.mv_cluster_boss_averages;
ALTER MATERIALIZED VIEW public.mv_cluster_boss_averages_restored
  RENAME TO mv_cluster_boss_averages;
CREATE UNIQUE INDEX idx_mv_cluster_boss_avg_pk
  ON public.mv_cluster_boss_averages (cluster_code, "Season", boss_name, "encounterId", rarity, set);
CREATE INDEX idx_mv_cluster_boss_avg_lookup
  ON public.mv_cluster_boss_averages (cluster_code, "Season");

REVOKE ALL ON TABLE public.mv_cluster_boss_averages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.mv_cluster_boss_averages TO authenticated;
GRANT ALL ON TABLE public.mv_cluster_boss_averages TO service_role;
DO $analytics$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'analytics_ro') THEN
    GRANT SELECT ON TABLE public.mv_cluster_boss_averages TO analytics_ro;
  END IF;
END;
$analytics$;

DO $schedule$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RETURN;
  END IF;
  EXECUTE $sql$
    SELECT cron.schedule(
      'refresh-cluster-boss-averages',
      '0 * * * *',
      'REFRESH MATERIALIZED VIEW CONCURRENTLY mv_cluster_boss_averages;')
  $sql$;
END;
$schedule$;

DROP FUNCTION public.refresh_cluster_boss_averages();
DROP TABLE public.cluster_boss_averages_guilds;
DROP TABLE public.cluster_boss_averages_state;
DELETE FROM public.raid_change_marks WHERE consumer = 'cluster_boss_averages';

DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261230020000' AND name = 'incremental_cluster_boss_averages';

NOTIFY pgrst, 'reload schema';
COMMIT;
