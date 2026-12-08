-- Personal War Room teams: own rows only, shape and cap guards, and an atomic
-- defence-line reorder, exercised as the authenticated role with synthetic
-- accounts. Grants and policies are read off the replayed schema.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(25);

SELECT is((SELECT count(*)::integer FROM supabase_migrations.schema_migrations
  WHERE version = '20261201120000' AND name = 'war_personal_teams'), 1,
  'the personal teams migration is recorded');
SELECT ok((SELECT relrowsecurity FROM pg_class
  WHERE oid = 'public.war_personal_teams'::regclass),
  'row level security is enabled');
SELECT ok(NOT has_table_privilege('anon', 'public.war_personal_teams', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.war_personal_teams', 'INSERT'),
  'anon holds no grant');
SELECT ok(has_table_privilege('authenticated', 'public.war_personal_teams', 'SELECT')
  AND has_table_privilege('authenticated', 'public.war_personal_teams', 'INSERT')
  AND has_table_privilege('authenticated', 'public.war_personal_teams', 'UPDATE')
  AND has_table_privilege('authenticated', 'public.war_personal_teams', 'DELETE')
  AND NOT has_table_privilege('authenticated', 'public.war_personal_teams', 'TRUNCATE'),
  'authenticated holds only the four row verbs');
SELECT is((SELECT count(*)::integer FROM pg_policy
  WHERE polrelid = 'public.war_personal_teams'::regclass), 4,
  'exactly four own-row policies exist');
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_proc
  WHERE oid = 'public.set_war_personal_defence_line(uuid[])'::regprocedure
    AND prosecdef),
  'the reorder function runs as the caller');
SELECT ok(NOT has_function_privilege('anon',
  'public.set_war_personal_defence_line(uuid[])', 'EXECUTE'),
  'anon cannot execute the reorder function');

ALTER TABLE auth.users DISABLE TRIGGER USER;
INSERT INTO auth.users(id) VALUES
  ('00000000-0000-4000-8000-00000000e001'),
  ('00000000-0000-4000-8000-00000000e002');
ALTER TABLE auth.users ENABLE TRIGGER USER;
GRANT USAGE ON SCHEMA extensions TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA extensions TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000e001","role":"authenticated"}', true);

SELECT lives_ok($$INSERT INTO public.war_personal_teams (id, user_id, side, name, heroes) VALUES
  ('00000000-0000-4000-8000-0000000a0001', '00000000-0000-4000-8000-00000000e001', 'defense', 'Wall one',
   '[{"unitId":"sampleAlpha","role":"core"},{"unitId":"sampleBravo","role":"flex"}]'),
  ('00000000-0000-4000-8000-0000000a0002', '00000000-0000-4000-8000-00000000e001', 'defense', 'Wall two',
   '[{"unitId":"sampleCharlie","role":"core"}]'),
  ('00000000-0000-4000-8000-0000000a0003', '00000000-0000-4000-8000-00000000e001', 'offense', 'Strike one',
   '[{"unitId":"sampleDelta","role":"core"}]')$$,
  'a member inserts their own teams');
SELECT throws_ok($$INSERT INTO public.war_personal_teams (user_id, side, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000e002', 'offense', 'Forged', '[{"unitId":"sampleAlpha","role":"core"}]')$$,
  '42501', NULL, 'a member cannot insert a row for another account');
SELECT throws_ok($$INSERT INTO public.war_personal_teams (user_id, side, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000e001', 'offense', 'wall ONE'::text, '[{"unitId":"sampleAlpha","role":"core"}]'),
  ('00000000-0000-4000-8000-00000000e001', 'defense', 'WALL one', '[{"unitId":"sampleAlpha","role":"core"}]')$$,
  '23505', NULL, 'a name is unique per side regardless of case');
SELECT throws_ok($$INSERT INTO public.war_personal_teams (user_id, side, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000e001', 'offense', 'Repeat', '[{"unitId":"sampleAlpha","role":"core"},{"unitId":"sampleAlpha","role":"flex"}]')$$,
  '22023', NULL, 'a repeated hero is rejected');
SELECT throws_ok($$INSERT INTO public.war_personal_teams (user_id, side, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000e001', 'offense', 'Bad role', '[{"unitId":"sampleAlpha","role":"captain"}]')$$,
  '22023', NULL, 'an unknown role is rejected');
SELECT throws_ok($$INSERT INTO public.war_personal_teams (user_id, side, name, heroes, line_position)
  VALUES ('00000000-0000-4000-8000-00000000e001', 'offense', 'Offense line', '[{"unitId":"sampleAlpha","role":"core"}]', 1)$$,
  '23514', NULL, 'only a defence team can hold a line position');

SELECT is((SELECT count(*)::integer FROM public.war_personal_teams), 3,
  'a member reads their own three teams');

SELECT lives_ok($$SELECT public.set_war_personal_defence_line(ARRAY[
  '00000000-0000-4000-8000-0000000a0001', '00000000-0000-4000-8000-0000000a0002']::uuid[])$$,
  'the line is set in order');
SELECT lives_ok($$SELECT public.set_war_personal_defence_line(ARRAY[
  '00000000-0000-4000-8000-0000000a0002', '00000000-0000-4000-8000-0000000a0001']::uuid[])$$,
  'two teams swap places in one call');
SELECT is((SELECT line_position::integer FROM public.war_personal_teams
  WHERE id = '00000000-0000-4000-8000-0000000a0002'), 1,
  'the swap landed in the requested order');
SELECT throws_ok($$SELECT public.set_war_personal_defence_line(ARRAY[
  '00000000-0000-4000-8000-0000000a0003']::uuid[])$$,
  'P0002', NULL, 'an offense team cannot join the defence line');
SELECT throws_ok($$SELECT public.set_war_personal_defence_line(ARRAY[
  '00000000-0000-4000-8000-0000000a0001', '00000000-0000-4000-8000-0000000a0001']::uuid[])$$,
  '22023', NULL, 'a team cannot be on the line twice');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000e002","role":"authenticated"}', true);
SELECT is((SELECT count(*)::integer FROM public.war_personal_teams), 0,
  'another member reads none of those rows');
WITH changed AS (
  UPDATE public.war_personal_teams SET name = 'Hijacked' RETURNING id)
SELECT is((SELECT count(*)::integer FROM changed), 0,
  'another member updates none of those rows');
WITH removed AS (
  DELETE FROM public.war_personal_teams RETURNING id)
SELECT is((SELECT count(*)::integer FROM removed), 0,
  'another member deletes none of those rows');
SELECT throws_ok($$SELECT public.set_war_personal_defence_line(ARRAY[
  '00000000-0000-4000-8000-0000000a0001']::uuid[])$$,
  'P0002', NULL, 'another member cannot place a foreign team on their line');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000e001","role":"authenticated"}', true);
SELECT throws_ok($$UPDATE public.war_personal_teams SET user_id = '00000000-0000-4000-8000-00000000e002'
  WHERE id = '00000000-0000-4000-8000-0000000a0001'$$,
  '42501', NULL, 'a team cannot be handed to another account');
SELECT is((SELECT count(*)::integer FROM public.war_personal_teams
  WHERE name IN ('Wall one', 'Wall two', 'Strike one')), 3,
  'the owner still holds all three teams after the foreign attempts');

SELECT * FROM finish();
ROLLBACK;
