BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(14);

-- A season is recomputed only when its raid rows or reference data changed.

INSERT INTO public.hero_mappings (id, unit_id, display_name)
VALUES (990011, 'zzTrackAlpha', 'Track Alpha'), (990012, 'zzTrackBeta', 'Track Beta'),
       (990013, 'zzTrackMow', 'Track Mow');

INSERT INTO public."EOT_GR_data" (
  "Guild", "encounterId", "encounterIndex", "damageType", "heroDetails",
  "machineOfWarDetails", "type", "unitId", rarity, set, "Season",
  "damageDealt", "remainingHp", "userId", "startedOn"
)
SELECT 'track-guild', 1, 0, 'Battle',
  CASE WHEN g % 2 = 0 THEN '[{"unitId":"zzTrackBeta"},{"unitId":"zzTrackAlpha"}]'
       ELSE '[{"unitId":"zzTrackAlpha","power":1},{"unitId":"zzTrackBeta"}]' END,
  '{"unitId":"zzTrackMow"}', 'TrackBoss', 'TrackBossUnit', 'Legendary', 1,
  season, 50000 + g * 100, 1000, 'track-player-' || g,
  '2026-01-01 00:00:00+00'::timestamptz + (g * interval '1 minute')
FROM generate_series(1, 12) AS g, (VALUES ('track-a'), ('track-b')) AS s(season);

CREATE TEMP VIEW marks AS
SELECT DISTINCT season FROM public.raid_change_marks
WHERE consumer = 'meta_atlas' AND season LIKE 'track-%';

SELECT results_eq('SELECT season FROM marks ORDER BY 1',
  $$VALUES ('track-a'), ('track-b')$$, 'inserting battles marks their seasons');

SELECT is((SELECT rows_affected FROM public.refresh_meta_atlas_season('track-a')),
  1::bigint, 'the first refresh publishes the team');
SELECT results_eq(
  $$SELECT team_composition, attack_count, damage_max FROM public.meta_atlas_data
    WHERE season = 'track-a'$$,
  $$VALUES ('Track Alpha, Track Beta + Track Mow', 12::bigint, 51200::bigint)$$,
  'battles listing the heroes in any order form one named team');
SELECT results_eq('SELECT season FROM marks', $$VALUES ('track-b')$$,
  'a refresh consumes only its own season''s marks');
SELECT public.refresh_meta_atlas_season('track-b');

-- A sync that upserts unchanged rows, or changes a column the atlas ignores.
UPDATE public."EOT_GR_data" SET "damageDealt" = "damageDealt", "loopIndex" = 2
WHERE "Guild" = 'track-guild';
SELECT is_empty('SELECT * FROM marks', 'an unchanged upsert marks nothing');

-- A sentinel shows whether a season was recomputed.
UPDATE public.meta_atlas_data SET damage_max = 1 WHERE season LIKE 'track-%';
SELECT is((SELECT rows_affected FROM public.refresh_meta_atlas_season('track-a')),
  0::bigint, 'an unchanged season is not recomputed');

UPDATE public."EOT_GR_data" SET "damageDealt" = 90000
WHERE "Guild" = 'track-guild' AND "Season" = 'track-a' AND "userId" = 'track-player-1';
SELECT results_eq('SELECT season FROM marks', $$VALUES ('track-a')$$,
  'a changed battle marks only its season');
SELECT is((SELECT rows_affected FROM public.refresh_meta_atlas_season('track-a')),
  1::bigint, 'the changed season is recomputed');

INSERT INTO public.meta_teams (team_name, trigger_heroes, match_type, is_meta, sort_order)
VALUES ('Track Meta', '["Track Alpha"]', 'any', true, -1);
SELECT public.refresh_meta_atlas_season('track-b');
SELECT is((SELECT meta_team FROM public.meta_atlas_data WHERE season = 'track-b'),
  'Track Meta', 'a meta team edit recomputes a season with no new battles');

UPDATE public.hero_mappings SET display_name = 'Track Gamma' WHERE unit_id = 'zzTrackMow';
SELECT is((SELECT rows_affected FROM public.refresh_meta_atlas_season('track-b')),
  1::bigint, 'a rename recomputes a season with no new battles');

UPDATE public.meta_atlas_data SET damage_max = 1 WHERE season = 'track-b';
UPDATE public.meta_atlas_refresh_state
SET refreshed_at = clock_timestamp() - interval '25 hours' WHERE season = 'track-b';
SELECT is((SELECT rows_affected FROM public.refresh_meta_atlas_season('track-b')),
  1::bigint, 'the daily recompute repairs a row nothing marked');

DELETE FROM public."EOT_GR_data" WHERE "Guild" = 'track-guild' AND "Season" = 'track-b';
SELECT results_eq('SELECT season FROM marks', $$VALUES ('track-b')$$,
  'deleted battles mark their season');

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.raid_change_marks', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.raid_change_marks', 'SELECT')
  AND NOT has_function_privilege('authenticated', 'public.meta_atlas_inputs_hash()', 'EXECUTE'),
  'clients cannot read the marks');
SELECT is(
  (SELECT prosecdef FROM pg_proc WHERE oid = 'public.mark_raid_changes()'::regprocedure),
  true, 'the trigger writes marks with its owner''s rights');

SELECT * FROM finish();
ROLLBACK;
