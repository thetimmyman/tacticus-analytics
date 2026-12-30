BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(16);

-- The refresh recomputes only the (season, cluster) pairs that changed.

INSERT INTO public.clusters (id, cluster_code, display_name, created_at)
VALUES
  ('b3000000-0000-4000-8000-000000000001', 'CRA', 'Rank Cluster A', now()),
  ('b3000000-0000-4000-8000-000000000002', 'CRB', 'Rank Cluster B', now());

INSERT INTO public.guild_config (
  id, guild_code, display_name, cluster_code, cluster_id, created_at, enabled
)
VALUES
  (929001, 'CRA-ONE', 'Rank One', 'CRA', 'b3000000-0000-4000-8000-000000000001', now(), true),
  (929002, 'CRB-ONE', 'Rank Two', 'CRB', 'b3000000-0000-4000-8000-000000000002', now(), true);

INSERT INTO public."EOT_GR_data" (
  "Guild", "Season", "displayName", "Name", "damageType", "damageDealt",
  "loopIndex", "tier", "set", "maxHp", "remainingHp", "startedOn",
  "completedOn", "encounterId", "rarity", "userId", "encounterIndex",
  "encounterType"
)
SELECT f.guild, f.season, f.player, 'BossA', 'Battle', f.damage,
       1, 6, 1, 12000, 5000,
       '2026-01-01 00:00:00+00'::timestamptz + (f.n * interval '1 minute'),
       '2026-01-01 00:00:30+00'::timestamptz + (f.n * interval '1 minute'),
       1, 'Legendary', f.player, 1, 'Boss'
FROM (VALUES
  (1, 'CRA-ONE', '902', 'rank-p1', 1000),
  (2, 'CRA-ONE', '902', 'rank-p2', 3000),
  (3, 'CRA-ONE', '903', 'rank-p1', 2000),
  (4, 'CRB-ONE', '902', 'rank-p3', 4000)
) AS f(n, guild, season, player, damage);

CREATE TEMP VIEW marks AS
SELECT DISTINCT season, cluster_code FROM public.cluster_rankings_dirty
WHERE cluster_code IN ('CRA', 'CRB');

SELECT results_eq(
  'SELECT season, cluster_code FROM marks ORDER BY 1, 2',
  $$VALUES ('902', 'CRA'), ('902', 'CRB'), ('903', 'CRA')$$,
  'inserting battles marks each pair they belong to'
);

DELETE FROM public.cluster_rankings_refresh_state;
SELECT public.refresh_cluster_rankings();

SELECT is_empty('SELECT * FROM marks', 'a refresh consumes the marks');
SELECT results_eq(
  $$SELECT season, cluster_code::text, stable_key, percent_vs_cluster, season_rank
    FROM public.mv_cluster_season_rankings
    WHERE cluster_code IN ('CRA', 'CRB') ORDER BY 1, 2, 3$$,
  $$VALUES ('902', 'CRA', 'rank-p1', -50.00, 2), ('902', 'CRA', 'rank-p2', 50.00, 1),
           ('902', 'CRB', 'rank-p3', 0.00, 1), ('903', 'CRA', 'rank-p1', 0.00, 1)$$,
  'the first refresh publishes every pair'
);

-- A sync that upserts unchanged rows, or changes a column nothing ranks on.
UPDATE public."EOT_GR_data" SET "damageDealt" = "damageDealt", "loopIndex" = 2
WHERE "Guild" IN ('CRA-ONE', 'CRB-ONE');

SELECT is_empty('SELECT * FROM marks', 'an unchanged upsert marks nothing');

UPDATE public."EOT_GR_data" SET "damageDealt" = 5000
WHERE "Guild" = 'CRA-ONE' AND "Season" = '902' AND "userId" = 'rank-p1';

SELECT results_eq(
  'SELECT season, cluster_code FROM marks',
  $$VALUES ('902', 'CRA')$$,
  'a changed battle marks only its own pair'
);

-- A sentinel in an untouched pair shows whether it was recomputed.
UPDATE public.mv_cluster_season_rankings SET battle_count = 99 WHERE cluster_code = 'CRB';

SELECT public.refresh_cluster_rankings();

SELECT results_eq(
  'SELECT season, cluster_code FROM marks',
  $$VALUES ('902', 'CRA')$$,
  'a call inside the window leaves the marks for the next one'
);

UPDATE public.cluster_rankings_refresh_state
SET last_refreshed_at = clock_timestamp() - interval '30 minutes';
SELECT public.refresh_cluster_rankings();

SELECT results_eq(
  $$SELECT stable_key, season_rank FROM public.mv_cluster_season_rankings
    WHERE season = '902' AND cluster_code = 'CRA' ORDER BY season_rank$$,
  $$VALUES ('rank-p1', 1), ('rank-p2', 2)$$,
  'the changed pair is re-ranked'
);
SELECT is(
  (SELECT battle_count FROM public.mv_cluster_season_rankings WHERE cluster_code = 'CRB'),
  99,
  'an unchanged pair is not recomputed'
);

UPDATE public.cluster_rankings_refresh_state
SET last_refreshed_at = clock_timestamp() - interval '30 minutes',
    last_full_at = clock_timestamp() - interval '25 hours';
SELECT public.refresh_cluster_rankings();

SELECT is(
  (SELECT battle_count FROM public.mv_cluster_season_rankings WHERE cluster_code = 'CRB'),
  1,
  'the daily full recompute repairs a pair nothing marked'
);

-- A guild that changes cluster marks the pair it leaves and the pair it joins.
UPDATE public."EOT_GR_data" SET cluster_code = 'CRA' WHERE "Guild" = 'CRB-ONE';
UPDATE public.guild_config
SET cluster_code = 'CRA', cluster_id = 'b3000000-0000-4000-8000-000000000001'
WHERE guild_code = 'CRB-ONE';

SELECT results_eq(
  'SELECT season, cluster_code FROM marks ORDER BY 1, 2',
  $$VALUES ('902', 'CRA'), ('902', 'CRB')$$,
  'a cluster move marks both pairs'
);

UPDATE public.cluster_rankings_refresh_state
SET last_refreshed_at = clock_timestamp() - interval '30 minutes';
SELECT public.refresh_cluster_rankings();

SELECT is_empty(
  $$SELECT 1 FROM public.mv_cluster_season_rankings WHERE cluster_code = 'CRB'$$,
  'the pair left empty is removed'
);
SELECT is(
  (SELECT count(*)::integer FROM public.mv_cluster_season_rankings
   WHERE season = '902' AND cluster_code = 'CRA'),
  3,
  'the joined pair ranks the moved player'
);

DELETE FROM public."EOT_GR_data" WHERE "Guild" = 'CRA-ONE' AND "Season" = '903';
UPDATE public.cluster_rankings_refresh_state
SET last_refreshed_at = clock_timestamp() - interval '30 minutes';
SELECT public.refresh_cluster_rankings();

SELECT is_empty(
  $$SELECT 1 FROM public.mv_cluster_season_rankings
    WHERE season = '903' AND cluster_code = 'CRA'$$,
  'deleted battles leave the rankings'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.mv_cluster_season_rankings', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.mv_cluster_season_rankings', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.cluster_rankings_dirty', 'SELECT'),
  'clients cannot read the rankings table or the marks'
);
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.cluster_season_ranking_rows(text,text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.cluster_season_ranking_rows(text,text)', 'EXECUTE'),
  'clients cannot compute another cluster''s rankings'
);

-- Writers other than the owner still leave marks.
SELECT is(
  (SELECT prosecdef FROM pg_proc WHERE oid = 'public.mark_cluster_rankings_dirty()'::regprocedure),
  true,
  'the trigger writes marks with its owner''s rights'
);

SELECT * FROM finish();
ROLLBACK;
