-- Saved custom teams: own rows only, shape and cap guards, exercised as the
-- authenticated role with synthetic accounts. Grants and policies are read off
-- the replayed schema.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(18);

SELECT is((SELECT count(*)::integer FROM supabase_migrations.schema_migrations
  WHERE version = '20261201130000' AND name = 'saved_custom_teams'), 1,
  'the saved teams migration is recorded');
SELECT ok((SELECT relrowsecurity FROM pg_class
  WHERE oid = 'public.saved_custom_teams'::regclass),
  'row level security is enabled');
SELECT ok(NOT has_table_privilege('anon', 'public.saved_custom_teams', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.saved_custom_teams', 'INSERT'),
  'anon holds no grant');
SELECT ok(has_table_privilege('authenticated', 'public.saved_custom_teams', 'SELECT')
  AND has_table_privilege('authenticated', 'public.saved_custom_teams', 'INSERT')
  AND has_table_privilege('authenticated', 'public.saved_custom_teams', 'UPDATE')
  AND has_table_privilege('authenticated', 'public.saved_custom_teams', 'DELETE')
  AND NOT has_table_privilege('authenticated', 'public.saved_custom_teams', 'TRUNCATE'),
  'authenticated holds only the four row verbs');
SELECT is((SELECT count(*)::integer FROM pg_policy
  WHERE polrelid = 'public.saved_custom_teams'::regclass), 4,
  'exactly four own-row policies exist');
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_proc
  WHERE oid = 'public.saved_custom_teams_guard()'::regprocedure AND prosecdef),
  'the guard function runs as the caller');

ALTER TABLE auth.users DISABLE TRIGGER USER;
INSERT INTO auth.users(id) VALUES
  ('00000000-0000-4000-8000-00000000f001'),
  ('00000000-0000-4000-8000-00000000f002');
ALTER TABLE auth.users ENABLE TRIGGER USER;
GRANT USAGE ON SCHEMA extensions TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA extensions TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f001","role":"authenticated"}', true);

SELECT lives_ok($$INSERT INTO public.saved_custom_teams (id, user_id, name, heroes) VALUES
  ('00000000-0000-4000-8000-0000000b0001', '00000000-0000-4000-8000-00000000f001', 'Opening line',
   '[{"unitId":"sampleAlpha","tier":"core"},{"unitId":"sampleBravo","tier":"secondary"}]'),
  ('00000000-0000-4000-8000-0000000b0002', '00000000-0000-4000-8000-00000000f001', 'Mop up',
   '[{"unitId":"sampleCharlie","tier":"tertiary"}]')$$,
  'a member inserts their own saved teams');
SELECT throws_ok($$INSERT INTO public.saved_custom_teams (user_id, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000f002', 'Forged', '[{"unitId":"sampleAlpha","tier":"core"}]')$$,
  '42501', NULL, 'a member cannot insert a row for another account');
SELECT throws_ok($$INSERT INTO public.saved_custom_teams (user_id, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000f001', 'OPENING line', '[{"unitId":"sampleAlpha","tier":"core"}]')$$,
  '23505', NULL, 'a name is unique per member regardless of case');
SELECT throws_ok($$INSERT INTO public.saved_custom_teams (user_id, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000f001', 'Repeat', '[{"unitId":"sampleAlpha","tier":"core"},{"unitId":"sampleAlpha","tier":"tertiary"}]')$$,
  '22023', NULL, 'a repeated hero is rejected');
SELECT throws_ok($$INSERT INTO public.saved_custom_teams (user_id, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000f001', 'Bad tier', '[{"unitId":"sampleAlpha","tier":"boss"}]')$$,
  '22023', NULL, 'an unknown tier is rejected');
SELECT throws_ok($$INSERT INTO public.saved_custom_teams (user_id, name, heroes)
  VALUES ('00000000-0000-4000-8000-00000000f001', 'Empty', '[]')$$,
  '23514', NULL, 'an empty line-up is rejected');

SELECT is((SELECT count(*)::integer FROM public.saved_custom_teams), 2,
  'a member reads their own two teams');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f002","role":"authenticated"}', true);
SELECT is((SELECT count(*)::integer FROM public.saved_custom_teams), 0,
  'another member reads none of those rows');
WITH changed AS (
  UPDATE public.saved_custom_teams SET name = 'Hijacked' RETURNING id)
SELECT is((SELECT count(*)::integer FROM changed), 0,
  'another member updates none of those rows');
WITH removed AS (
  DELETE FROM public.saved_custom_teams RETURNING id)
SELECT is((SELECT count(*)::integer FROM removed), 0,
  'another member deletes none of those rows');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f001","role":"authenticated"}', true);
SELECT throws_ok($$UPDATE public.saved_custom_teams SET user_id = '00000000-0000-4000-8000-00000000f002'
  WHERE id = '00000000-0000-4000-8000-0000000b0001'$$,
  '42501', NULL, 'a team cannot be handed to another account');
SELECT is((SELECT count(*)::integer FROM public.saved_custom_teams
  WHERE name IN ('Opening line', 'Mop up')), 2,
  'the owner still holds both teams after the foreign attempts');

SELECT * FROM finish();
ROLLBACK;
