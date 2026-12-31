-- The hourly War Room refresh: right counts, no rebuild while the wars are
-- unchanged, and a rebuild after every kind of change. Synthetic wars only.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(13);

SELECT is((SELECT count(*)::integer FROM supabase_migrations.schema_migrations
  WHERE version = '20261229220000' AND name = 'war_meta_insights_skip_unchanged'), 1,
  'the migration is recorded');

DELETE FROM public.war_meta_insights;
INSERT INTO public.guild_config (guild_code, display_name)
VALUES ('SYNWAR', 'Synthetic war guild');
INSERT INTO public.guild_war_matches
  (war_id, guild_code, opponent_guild_name, war_status, war_season, battlefield_level, updated_at)
VALUES ('synthetic-war', 'SYNWAR', 'Synthetic opponent', 'completed', 900, 3, now() - interval '1 day');

-- 60 battles between two known line-ups, every second one with the heroes in
-- another order, 20 of them held; and one battle against an NPC line-up.
INSERT INTO public.guild_war_battles
  (war_id, guild_code, event_id, attempt_result, attacker_units_json, defender_units_json, updated_at)
SELECT 'synthetic-war', 'SYNWAR', gen_random_uuid(),
  CASE WHEN n <= 20 THEN 'loss' ELSE 'win' END,
  (SELECT jsonb_agg(jsonb_build_object('unitId', u) ORDER BY CASE WHEN n % 2 = 0 THEN u END, u DESC)
   FROM unnest(ARRAY['adeptCelestine', 'tauCrisis', 'genesPrimus', 'bloodMephiston', 'genesKelermorph']) u),
  (SELECT jsonb_agg(jsonb_build_object('unitId', u, 'remainingHPAfter', CASE WHEN n <= 20 THEN 5 ELSE 0 END)
     ORDER BY CASE WHEN n % 2 = 0 THEN u END, u DESC)
   FROM unnest(ARRAY['tyranOne', 'tyranTwo', 'tyranThree', 'sampleFour', 'sampleFive']) u),
  now() - interval '1 day'
FROM generate_series(1, 60) n;
INSERT INTO public.guild_war_battles
  (war_id, guild_code, event_id, attempt_result, attacker_units_json, defender_units_json, updated_at)
VALUES ('synthetic-war', 'SYNWAR', gen_random_uuid(), 'win',
  '[{"unitId":"a"},{"unitId":"b"},{"unitId":"c"},{"unitId":"d"},{"unitId":"e"}]',
  '[{"unitId":"templNpc1Initiate"},{"unitId":"b"},{"unitId":"c"},{"unitId":"d"},{"unitId":"e"}]',
  now() - interval '1 day');

SELECT lives_ok('SELECT public.refresh_war_meta_insights()', 'the first refresh runs');
SELECT is((SELECT (snapshot->>'battles')::integer FROM public.war_meta_insights), 60,
  'it counts the player battles and skips the NPC line-up');
SELECT is((SELECT snapshot->'matchups' FROM public.war_meta_insights),
  '{"CRIMJ": {"Tyranids": [40, 60]}}'::jsonb,
  'the same heroes in another order are the same team');

-- A marker in the stored counts survives a skip and is overwritten by a rebuild.
CREATE FUNCTION pg_temp.mark() RETURNS void LANGUAGE sql AS $$
  UPDATE public.war_meta_insights SET refreshed_at = now() - interval '2 hours',
    snapshot = snapshot || '{"battles": -1, "generatedAt": "2000-01-01T00:00:00Z"}'
$$;
CREATE FUNCTION pg_temp.battles_after_refresh() RETURNS integer LANGUAGE sql AS $$
  SELECT public.refresh_war_meta_insights();
  SELECT (snapshot->>'battles')::integer FROM public.war_meta_insights
$$;

SELECT pg_temp.mark();
SELECT is(pg_temp.battles_after_refresh(), -1, 'unchanged wars are not counted again');
SELECT is((SELECT refreshed_at FROM public.war_meta_insights), now(),
  'a skipped rebuild still moves the refresh time');
SELECT is((SELECT snapshot->>'generatedAt' FROM public.war_meta_insights),
  to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'and the date the War Room shows');
SELECT is((SELECT snapshot->'matchups' FROM public.war_meta_insights),
  '{"CRIMJ": {"Tyranids": [40, 60]}}'::jsonb, 'and keeps the counts');

UPDATE public.guild_war_battles SET attempt_result = 'win'
WHERE id = (SELECT id FROM public.guild_war_battles WHERE guild_code = 'SYNWAR'
  AND attempt_result = 'loss' LIMIT 1);
SELECT pg_temp.mark();
SELECT is(pg_temp.battles_after_refresh(), 60, 'an edited battle causes a rebuild');

DELETE FROM public.guild_war_battles
WHERE id = (SELECT id FROM public.guild_war_battles WHERE guild_code = 'SYNWAR'
  AND defender_units_json::text NOT LIKE '%Npc%' LIMIT 1);
SELECT pg_temp.mark();
SELECT is(pg_temp.battles_after_refresh(), 59, 'a deleted battle causes a rebuild');

UPDATE public.guild_war_matches SET battlefield_level = 4 WHERE war_id = 'synthetic-war';
SELECT pg_temp.mark();
SELECT is(pg_temp.battles_after_refresh(), 59, 'an edited match causes a rebuild');

INSERT INTO public.guild_war_matches
  (war_id, guild_code, opponent_guild_name, war_status, war_season, battlefield_level)
VALUES ('synthetic-later-war', 'SYNWAR', 'Synthetic opponent', 'active', 904, 3);
SELECT pg_temp.mark();
SELECT is(pg_temp.battles_after_refresh(), 0,
  'a new season moves the four-season window, also before its first battle');

SELECT pg_temp.mark();
UPDATE public.war_meta_insights SET inputs = NULL;
SELECT is(pg_temp.battles_after_refresh(), 0, 'a row without a fingerprint is rebuilt');

SELECT * FROM finish();
ROLLBACK;
