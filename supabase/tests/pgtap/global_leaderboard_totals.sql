BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(2);

INSERT INTO public.clusters (cluster_code, display_name) VALUES ('LBC', 'Board Cluster');

INSERT INTO public.guild_config
  (id, guild_code, display_name, cluster_code, explore_privacy_mode, created_at, enabled)
VALUES
  (931301, 'LB-ONE', 'Board One', 'LBC', '["public"]', now(), true),
  (931302, 'LB-TWO', 'Board Two', NULL, '["hide_players"]', now(), true),
  (931303, 'LB-GONE', 'Board Gone', NULL, '["hide_all"]', now(), true);

INSERT INTO public."EOT_GR_data" (
  "Guild", "Season", "userId", "displayName", "damageType", "damageDealt",
  "startedOn", "completedOn", "encounterId", "encounterIndex"
)
SELECT f.guild, '9999', f.player, f.player, 'Battle', f.damage, f.at, f.at, 1, 0
FROM (VALUES
  ('LB-ONE', 'first', 100, '2026-01-01 00:00:00+00'::timestamptz),
  ('LB-ONE', 'first', 201, '2026-01-01 01:00:00+00'),
  ('LB-ONE', 'first', 0, '2026-01-01 02:00:00+00'),
  ('LB-TWO', 'second', 500, '2026-01-01 00:00:00+00'),
  ('LB-GONE', 'third', 900, '2026-01-01 00:00:00+00')
) AS f(guild, player, damage, at);

SELECT results_eq(
  $$SELECT rank, display_name, guild_display_name, cluster_display_name,
           battle_count, total_damage, avg_damage, max_damage
      FROM public.get_public_global_leaderboard(25)$$,
  $$VALUES
    (1::bigint, 'Anonymous Warrior'::text, 'Board Two'::text, 'Independent'::text,
     1::bigint, 500::numeric, 500::numeric, 500::bigint),
    (2, 'first', 'Board One', (SELECT display_name::text FROM public.clusters WHERE cluster_code = 'LBC'),
     2, 301, 151, 201)$$,
  'totals, names and privacy modes are served per player');

SELECT ok(
  strpos(pg_get_functiondef('public.get_public_global_leaderboard(integer)'::regprocedure),
    'totals AS (') > 0,
  'raid rows are totalled before the joins');

SELECT * FROM finish();
ROLLBACK;
