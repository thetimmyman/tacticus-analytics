-- Season start claims: guild-scoped reads, self claims, officer assignment and
-- the one-slot, one-member keys, exercised as the authenticated role with
-- synthetic accounts. Grants and policies are read off the replayed schema.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(22);

SELECT is((SELECT count(*)::integer FROM supabase_migrations.schema_migrations
  WHERE version = '20261201140000' AND name = 'season_start_claims'), 1,
  'the season start claims migration is recorded');
SELECT ok((SELECT relrowsecurity FROM pg_class
  WHERE oid = 'public.season_start_claims'::regclass),
  'row level security is enabled');
SELECT ok(NOT has_table_privilege('anon', 'public.season_start_claims', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.season_start_claims', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.season_start_claims', 'DELETE'),
  'anon holds no grant');
SELECT ok(has_table_privilege('authenticated', 'public.season_start_claims', 'SELECT')
  AND has_table_privilege('authenticated', 'public.season_start_claims', 'INSERT')
  AND has_table_privilege('authenticated', 'public.season_start_claims', 'DELETE')
  AND NOT has_table_privilege('authenticated', 'public.season_start_claims', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.season_start_claims', 'TRUNCATE'),
  'authenticated holds select, insert and delete only');
SELECT is((SELECT count(*)::integer FROM pg_policy
  WHERE polrelid = 'public.season_start_claims'::regclass), 3,
  'exactly three policies exist');
SELECT is((SELECT count(*)::integer FROM pg_policy
  WHERE polrelid = 'public.season_start_claims'::regclass
    AND (pg_get_expr(polqual, polrelid) ~ '(FROM|JOIN)\s+(public\.)?player_mapping\M'
      OR pg_get_expr(polwithcheck, polrelid) ~ '(FROM|JOIN)\s+(public\.)?player_mapping\M')),
  0, 'policies resolve membership through the caller helper, not player_mapping');

ALTER TABLE auth.users DISABLE TRIGGER USER;
INSERT INTO auth.users(id) VALUES
  ('00000000-0000-4000-8000-00000000f001'),
  ('00000000-0000-4000-8000-00000000f002'),
  ('00000000-0000-4000-8000-00000000f003'),
  ('00000000-0000-4000-8000-00000000f004');
ALTER TABLE auth.users ENABLE TRIGGER USER;

INSERT INTO public.guild_config (guild_code, display_name)
VALUES ('CLAIM-A', 'Claim A'), ('CLAIM-B', 'Claim B');

ALTER TABLE public.player_mapping DISABLE TRIGGER USER;
INSERT INTO public.player_mapping (
  player_id, display_name, user_id, guild_code, role, is_current, is_active
) VALUES
  ('CLAIM-OFFICER', 'Officer', '00000000-0000-4000-8000-00000000f001',
   'CLAIM-A', 'officer'::public.app_role, true, true),
  ('CLAIM-MEMBER', 'Member', '00000000-0000-4000-8000-00000000f002',
   'CLAIM-A', 'member'::public.app_role, true, true),
  ('CLAIM-PEER', 'Peer', '00000000-0000-4000-8000-00000000f003',
   'CLAIM-A', 'member'::public.app_role, true, true),
  ('CLAIM-OUTSIDER', 'Outsider', '00000000-0000-4000-8000-00000000f004',
   'CLAIM-B', 'leader'::public.app_role, true, true);
ALTER TABLE public.player_mapping ENABLE TRIGGER USER;

GRANT USAGE ON SCHEMA extensions TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA extensions TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f002","role":"authenticated"}', true);

SELECT lives_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-A', 114, 3, 0, 0, 'CLAIM-MEMBER')$$,
  'a member claims a slot for themselves');
SELECT is((SELECT claimed_by::text FROM public.season_start_claims
  WHERE player_id = 'CLAIM-MEMBER'), '00000000-0000-4000-8000-00000000f002',
  'the claim records the signed-in account');
SELECT throws_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-A', 114, 2, 1, 0, 'CLAIM-PEER')$$,
  '42501', NULL, 'a member cannot claim for another member');
SELECT throws_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-B', 114, 2, 1, 0, 'CLAIM-MEMBER')$$,
  '42501', NULL, 'a member cannot claim in a guild they are not in');
SELECT throws_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id, claimed_by)
  VALUES ('CLAIM-A', 114, 2, 1, 0, 'CLAIM-MEMBER', '00000000-0000-4000-8000-00000000f003')$$,
  '42501', NULL, 'a claim cannot name another account as its author');
SELECT throws_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-A', 114, 2, 1, 0, 'CLAIM-MEMBER')$$,
  '23505', NULL, 'a member holds one slot per season');
SELECT throws_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-A', 114, 9, 0, 0, 'CLAIM-MEMBER')$$,
  '23514', NULL, 'an unknown tier is rejected');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f003","role":"authenticated"}', true);
SELECT is((SELECT count(*)::integer FROM public.season_start_claims), 1,
  'a guild member reads the guild claims');
SELECT throws_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-A', 114, 3, 0, 0, 'CLAIM-PEER')$$,
  '23505', NULL, 'a slot has one claimant');
WITH removed AS (
  DELETE FROM public.season_start_claims RETURNING id)
SELECT is((SELECT count(*)::integer FROM removed), 0,
  'a member cannot clear another member''s claim');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f004","role":"authenticated"}', true);
SELECT is((SELECT count(*)::integer FROM public.season_start_claims), 0,
  'a member of another guild reads none of those claims');
WITH removed AS (
  DELETE FROM public.season_start_claims RETURNING id)
SELECT is((SELECT count(*)::integer FROM removed), 0,
  'a leader of another guild clears none of those claims');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f001","role":"authenticated"}', true);
SELECT lives_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-A', 114, 1, 2, 0, 'CLAIM-PEER')$$,
  'an officer assigns a slot to a guild member');
SELECT throws_ok($$INSERT INTO public.season_start_claims
  (guild_code, season, tier, set_index, encounter_index, player_id)
  VALUES ('CLAIM-B', 114, 1, 2, 0, 'CLAIM-PEER')$$,
  '42501', NULL, 'an officer cannot assign in another guild');
WITH removed AS (
  DELETE FROM public.season_start_claims
   WHERE player_id = 'CLAIM-MEMBER' RETURNING id)
SELECT is((SELECT count(*)::integer FROM removed), 1,
  'an officer clears a member''s claim');

SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000f003","role":"authenticated"}', true);
WITH removed AS (
  DELETE FROM public.season_start_claims
   WHERE player_id = 'CLAIM-PEER' RETURNING id)
SELECT is((SELECT count(*)::integer FROM removed), 1,
  'a member clears their own claim, even one an officer assigned');

SELECT * FROM finish();
ROLLBACK;
