BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(12);

-- The refresh recomputes only the (season, cluster) pairs that changed.

INSERT INTO public.clusters (id, cluster_code, display_name, created_at)
VALUES
  ('b4000000-0000-4000-8000-000000000001', 'AVA', 'Average Cluster A', now()),
  ('b4000000-0000-4000-8000-000000000002', 'AVB', 'Average Cluster B', now());

INSERT INTO public.guild_config (
  id, guild_code, display_name, cluster_code, cluster_id, created_at, enabled
)
VALUES
  (929011, 'AVA-ONE', 'Average One', 'AVA', 'b4000000-0000-4000-8000-000000000001', now(), true),
  (929012, 'AVB-ONE', 'Average Two', 'AVB', 'b4000000-0000-4000-8000-000000000002', now(), true);

INSERT INTO public."EOT_GR_data" (
  "Guild", "Season", "displayName", "Name", "damageType", "damageDealt",
  "set", "maxHp", "remainingHp", "startedOn", "encounterId", "rarity", "userId",
  "type", "heroDetails"
)
SELECT f.guild, f.season, 'avg-player', 'BossA', 'Battle', f.damage, 1, 120000, 50000,
       '2026-01-01 00:00:00+00'::timestamptz + (f.n * interval '1 minute'),
       1, 'Legendary', 'avg-player-' || f.n, 'BossA', '[{"unitId":"zzAvg"}]'
FROM (VALUES
  (1, 'AVA-ONE', '902', 10000),
  (2, 'AVA-ONE', '902', 30000),
  (3, 'AVA-ONE', '903', 20000),
  (4, 'AVB-ONE', '902', 40000)
) AS f(n, guild, season, damage);

CREATE TEMP VIEW marks AS
SELECT DISTINCT season, guild_code FROM public.raid_change_marks
WHERE consumer = 'cluster_boss_averages' AND guild_code IN ('AVA-ONE', 'AVB-ONE');
CREATE TEMP VIEW averages AS
SELECT "Season" AS season, cluster_code::text AS cluster, cluster_avg::integer AS average,
       battle_count::integer AS battles
FROM public.mv_cluster_boss_averages WHERE cluster_code IN ('AVA', 'AVB');

SELECT results_eq('SELECT season, guild_code FROM marks ORDER BY 1, 2',
  $$VALUES ('902', 'AVA-ONE'), ('902', 'AVB-ONE'), ('903', 'AVA-ONE')$$,
  'inserting battles marks each season and guild');

SELECT public.refresh_cluster_boss_averages();

SELECT is_empty('SELECT * FROM marks', 'a refresh consumes its marks');
SELECT results_eq('SELECT * FROM averages ORDER BY 1, 2',
  $$VALUES ('902', 'AVA', 20000, 2), ('902', 'AVB', 40000, 1), ('903', 'AVA', 20000, 1)$$,
  'the first refresh publishes every pair');
SELECT ok(
  EXISTS (SELECT 1 FROM public.raid_change_marks WHERE consumer = 'meta_atlas'),
  'another consumer''s marks are left alone');

-- A sentinel in an untouched pair shows whether it was recomputed.
UPDATE public.mv_cluster_boss_averages SET battle_count = 99 WHERE cluster_code = 'AVB';
UPDATE public."EOT_GR_data" SET "damageDealt" = 50000
WHERE "Guild" = 'AVA-ONE' AND "Season" = '902' AND "userId" = 'avg-player-1';
SELECT public.refresh_cluster_boss_averages();

SELECT results_eq('SELECT * FROM averages ORDER BY 1, 2',
  $$VALUES ('902', 'AVA', 40000, 2), ('902', 'AVB', 40000, 99), ('903', 'AVA', 20000, 1)$$,
  'only the changed pair is recomputed');

UPDATE public.cluster_boss_averages_state
SET last_full_at = clock_timestamp() - interval '25 hours';
SELECT public.refresh_cluster_boss_averages();

SELECT is((SELECT battles FROM averages WHERE cluster = 'AVB'), 1,
  'the daily full recompute repairs a pair nothing marked');

-- A guild that changes cluster moves its battles without any raid write.
UPDATE public.guild_config
SET cluster_code = 'AVA', cluster_id = 'b4000000-0000-4000-8000-000000000001'
WHERE guild_code = 'AVB-ONE';
DELETE FROM public.raid_change_marks;
SELECT public.refresh_cluster_boss_averages();

SELECT results_eq('SELECT * FROM averages ORDER BY 1, 2',
  $$VALUES ('902', 'AVA', 40000, 3), ('903', 'AVA', 20000, 1)$$,
  'a cluster move recomputes both clusters');

DELETE FROM public."EOT_GR_data" WHERE "Guild" = 'AVA-ONE' AND "Season" = '903';
SELECT public.refresh_cluster_boss_averages();

SELECT is_empty($$SELECT 1 FROM averages WHERE season = '903'$$,
  'deleted battles leave the averages');

SELECT ok(
  has_table_privilege('authenticated', 'public.mv_cluster_boss_averages', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.mv_cluster_boss_averages', 'INSERT, UPDATE, DELETE')
  AND NOT has_table_privilege('anon', 'public.mv_cluster_boss_averages', 'SELECT'),
  'the table has the view''s client access');
SET LOCAL ROLE authenticated;
CREATE TEMP TABLE seen AS
SELECT count(*)::integer AS n FROM public.mv_cluster_boss_averages WHERE cluster_code = 'AVA';
RESET ROLE;
SELECT is((SELECT n FROM seen), 1, 'row security lets a signed-in user read it');
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.refresh_cluster_boss_averages()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.refresh_cluster_boss_averages()', 'EXECUTE'),
  'clients cannot run the refresh');
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.cluster_boss_averages_guilds', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.cluster_boss_averages_state', 'SELECT'),
  'clients cannot read the refresh state');

SELECT * FROM finish();
ROLLBACK;
