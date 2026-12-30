BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(14);

-- The published stats must equal the live count while only marked seasons are recounted.

INSERT INTO public.guild_config (id, guild_code, display_name, created_at, enabled)
VALUES
  (930001, 'STATS-ONE', 'Stats One', now(), true),
  (930002, 'STATS-TWO', 'Stats Two', now(), true);

INSERT INTO public."EOT_GR_data" (
  "Guild", "Season", "displayName", "damageType", "damageDealt",
  "startedOn", "completedOn", "encounterId", "userId", "encounterIndex"
)
SELECT f.guild, f.season, f.player, 'Battle', f.damage,
       '2026-01-01 00:00:00+00'::timestamptz + (f.n * interval '1 minute'),
       '2026-01-01 00:00:30+00'::timestamptz + (f.n * interval '1 minute'),
       1, f.player, 1
FROM (VALUES
  (1, 'STATS-ONE', '912', 'stats-p1', 1000),
  (2, 'STATS-ONE', '912', 'stats-p2', 3000),
  (3, 'STATS-ONE', '913', 'stats-p1', 2000),
  (4, 'STATS-TWO', '913', 'stats-p3', NULL),
  (5, 'STATS-TWO', NULL, 'stats-p3', 70)
) AS f(n, guild, season, player, damage);

CREATE TEMP VIEW published AS SELECT s FROM public.mv_public_stats;
CREATE TEMP VIEW marks AS
SELECT DISTINCT season FROM public.public_stats_dirty;

UPDATE public.public_stats_totals_state SET last_full_at = NULL;
SELECT public.refresh_public_stats();

SELECT is((SELECT s FROM published), public.get_public_stats_live(),
  'a full recount publishes exactly the live stats');
SELECT is_empty('SELECT * FROM marks', 'a refresh consumes the marks');

-- A sync that upserts unchanged rows, or changes a column no total reads.
UPDATE public."EOT_GR_data" SET "damageDealt" = "damageDealt", "loopIndex" = 2
WHERE "Guild" IN ('STATS-ONE', 'STATS-TWO');
SELECT is_empty('SELECT * FROM marks', 'an unchanged upsert marks nothing');

UPDATE public."EOT_GR_data" SET "damageDealt" = 5000
WHERE "Guild" = 'STATS-ONE' AND "Season" = '912' AND "userId" = 'stats-p1';
SELECT results_eq('SELECT season FROM marks', $$VALUES ('912')$$,
  'a changed battle marks only its season');

-- A sentinel in an untouched season shows whether it was recounted.
UPDATE public.public_stats_season_totals SET battles = battles + 1000
WHERE season = '913';
SELECT public.refresh_public_stats();
SELECT is(
  (SELECT (s->>'total_damage')::bigint FROM published),
  (public.get_public_stats_live()->>'total_damage')::bigint,
  'the marked season is recounted');
SELECT is(
  (SELECT (s->>'battles_tracked')::bigint FROM published),
  (public.get_public_stats_live()->>'battles_tracked')::bigint + 1000,
  'an unmarked season is not recounted');

UPDATE public.public_stats_totals_state
SET last_full_at = clock_timestamp() - interval '25 hours';
SELECT public.refresh_public_stats();
SELECT is((SELECT s FROM published), public.get_public_stats_live(),
  'the daily full recount repairs a season nothing marked');

UPDATE public."EOT_GR_data" SET "Season" = '914'
WHERE "Guild" = 'STATS-ONE' AND "Season" = '913';
UPDATE public."EOT_GR_data" SET "damageDealt" = 90
WHERE "Guild" = 'STATS-TWO' AND "Season" IS NULL;
SELECT set_eq('SELECT season FROM marks', $$VALUES ('913'), ('914'), (NULL)$$,
  'a season move marks both seasons, and rows without a season are marked');
SELECT public.refresh_public_stats();
SELECT is((SELECT s FROM published), public.get_public_stats_live(),
  'moved and seasonless rows are recounted');

DELETE FROM public."EOT_GR_data"
WHERE "Guild" = 'STATS-ONE' AND "Season" = '914';
SELECT public.refresh_public_stats();
SELECT is((SELECT s FROM published), public.get_public_stats_live(),
  'deleted battles leave the totals');

TRUNCATE public."EOT_GR_data";
SELECT public.refresh_public_stats();
SELECT is((SELECT s FROM published), public.get_public_stats_live(),
  'emptying the raid table forces a full recount');

SELECT ok(has_table_privilege('service_role', 'public.mv_public_stats', 'SELECT'),
  'the rebuilt view stays readable by the service role');
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.public_stats_season_totals', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.public_stats_dirty', 'SELECT')
  AND NOT has_function_privilege('anon', 'public.public_stats_from_totals()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated',
    'public.recompute_public_stats_season(text)', 'EXECUTE'),
  'clients cannot read the totals or recount them');
-- Writers other than the owner still leave marks.
SELECT is(
  (SELECT prosecdef FROM pg_proc WHERE oid = 'public.mark_public_stats_dirty()'::regprocedure),
  true, 'the trigger writes marks with its owner''s rights');

SELECT * FROM finish();
ROLLBACK;
