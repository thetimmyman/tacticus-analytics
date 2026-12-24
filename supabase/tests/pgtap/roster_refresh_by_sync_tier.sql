-- Background roster checks wait longer only for guilds whose current members
-- have a known, old last visit. The stored tier decides nothing here, so this
-- works whether or not the tier job runs.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(16);

INSERT INTO public.guild_config
  (id, guild_code, display_name, created_at, enabled, sync_tier, realtime_sync)
VALUES
  (931001, 'TWRT-ACTIVE', 'Tier fixture 1', now(), true, 'active', false),
  (931002, 'TWRT-WARM', 'Tier fixture 2', now(), true, 'warm', false),
  (931003, 'TWRT-DORMANT', 'Tier fixture 3', now(), true, 'dormant', false),
  (931004, 'TWRT-OUTDATED', 'Tier fixture 4', now(), true, 'dormant', false),
  (931005, 'TWRT-REALTIME', 'Tier fixture 5', now(), true, 'dormant', true),
  (931006, 'TWRT-DISABLED', 'Tier fixture 6', now(), false, 'active', false),
  (931007, 'TWRT-NEVER-DEMOTED', 'Tier fixture 7', now(), true, 'active', false),
  (931008, 'TWRT-UNSEEN', 'Tier fixture 8', now(), true, 'dormant', false);

-- Member 7 visited yesterday, which is what makes member 4's guild not quiet.
-- Nobody in member 9's guild has a recorded visit.
INSERT INTO public.player_mapping
  (id, player_id, display_name, guild_code, role, is_current, last_active_at, created_at, updated_at)
VALUES
  (931001, 'twrt-1', 'Tier member 1', 'TWRT-ACTIVE', 'member', true, now() - interval '1 day', now(), now()),
  (931002, 'twrt-2', 'Tier member 2', 'TWRT-WARM', 'member', true, now() - interval '10 days', now(), now()),
  (931003, 'twrt-3', 'Tier member 3', 'TWRT-DORMANT', 'member', true, now() - interval '60 days', now(), now()),
  (931004, 'twrt-4', 'Tier member 4', 'TWRT-OUTDATED', 'member', true, NULL, now(), now()),
  (931005, 'twrt-5', 'Tier member 5', 'TWRT-REALTIME', 'member', true, now() - interval '60 days', now(), now()),
  (931006, 'twrt-6', 'Tier member 6', 'TWRT-DISABLED', 'member', true, now(), now(), now()),
  (931007, 'twrt-7', 'Tier member 7', 'TWRT-OUTDATED', 'member', true, now() - interval '1 day', now(), now()),
  (931008, 'twrt-8', 'Tier member 8', 'TWRT-NEVER-DEMOTED', 'member', true, now() - interval '60 days', now(), now()),
  (931009, 'twrt-9', 'Tier member 9', 'TWRT-UNSEEN', 'member', true, NULL, now(), now());

INSERT INTO public.player_roster_sync_state
  (player_mapping_id, attempt_id, attempted_at, verified_at, snapshot_hash)
SELECT id, gen_random_uuid(), now(), now(), repeat('a', 64)
FROM generate_series(931001, 931009) id;

CREATE FUNCTION pg_temp.checked(p_age interval) RETURNS void LANGUAGE sql AS $$
  UPDATE public.player_roster_sync_state
  SET attempted_at = now() - p_age, verified_at = now() - p_age
  WHERE player_mapping_id BETWEEN 931001 AND 931009
$$;
CREATE FUNCTION pg_temp.due() RETURNS integer[] LANGUAGE sql AS $$
  SELECT array_agg(id ORDER BY id) FROM public.get_player_roster_refresh_candidates(
    ARRAY(SELECT generate_series(931001, 931009)), 1200, 300, true, 14400, 43200) id
$$;
CREATE FUNCTION pg_temp.claimed(p_id integer) RETURNS boolean LANGUAGE sql AS $$
  SELECT public.try_begin_player_roster_refresh(p_id, NULL, 1200, 300, true, 14400, 43200)
    <> 'null'::jsonb
$$;

SELECT pg_temp.checked('1 hour');
SELECT is(pg_temp.due(), ARRAY[931001, 931004, 931005, 931007, 931009],
  'after an hour only recently visited, realtime and never recorded guilds are due');
SELECT is(
  (SELECT array_agg(id ORDER BY id) FROM public.get_player_roster_refresh_candidates(
    ARRAY(SELECT generate_series(931001, 931009)), 1200, 300) id),
  ARRAY[931001, 931002, 931003, 931004, 931005, 931007, 931008, 931009],
  'a caller that names no quiet waits gets every enabled guild, as before');
SELECT ok(NOT pg_temp.claimed(931003) AND NOT pg_temp.claimed(931008),
  'a quiet member cannot be claimed early, even if the stored tier is still active');

SELECT pg_temp.checked('5 hours');
SELECT is(pg_temp.due(), ARRAY[931001, 931002, 931004, 931005, 931007, 931009],
  'a warm guild falls due after four hours');

SELECT pg_temp.checked('13 hours');
SELECT is(pg_temp.due(),
  ARRAY[931001, 931002, 931003, 931004, 931005, 931007, 931008, 931009],
  'a dormant guild still falls due after twelve hours');

SELECT pg_temp.checked('1 hour');
UPDATE public.player_mapping SET last_active_at = now() WHERE id = 931003;
SELECT ok(pg_temp.claimed(931003),
  'one visit makes the guild due again before its stored tier is updated');
SELECT ok(NOT pg_temp.claimed(931003), 'the same member cannot be claimed twice');

SELECT throws_ok(
  'SELECT * FROM public.get_player_roster_refresh_candidates(ARRAY[931001], 1200, 300, true, 14400)',
  '22023', NULL, 'a warm wait without a dormant one is refused');
SELECT throws_ok(
  'SELECT * FROM public.get_player_roster_refresh_candidates(ARRAY[931001], 1200, 300, true, 600, 43200)',
  '22023', NULL, 'a quiet guild can never be checked more often than an active one');

SELECT is(
  ARRAY[
    public.sync_tier_for_last_visit(now() - interval '6 days 23 hours'),
    public.sync_tier_for_last_visit(now() - interval '7 days'),
    public.sync_tier_for_last_visit(now() - interval '29 days 23 hours'),
    public.sync_tier_for_last_visit(now() - interval '30 days'),
    public.sync_tier_for_last_visit(NULL)
  ],
  ARRAY['active', 'warm', 'warm', 'dormant', 'dormant'],
  'the tier limits are seven and thirty days');

UPDATE public.player_mapping SET last_active_at = now() - interval '8 days' WHERE id = 931001;
SELECT is(
  (SELECT jsonb_object_agg(guild_code, old_tier || '>' || new_tier)
   FROM public.recalculate_sync_tiers() WHERE guild_code LIKE 'TWRT-%'),
  jsonb_build_object(
    'TWRT-ACTIVE', 'active>warm',
    'TWRT-DORMANT', 'dormant>active',
    'TWRT-NEVER-DEMOTED', 'active>dormant',
    'TWRT-OUTDATED', 'dormant>active'),
  'the tier job reports only enabled guilds whose tier changed');

SELECT ok(NOT has_function_privilege(role_name,
  'public.get_player_roster_refresh_candidates(integer[],integer,integer,boolean,integer,integer)', 'EXECUTE')
  AND NOT has_function_privilege(role_name,
  'public.try_begin_player_roster_refresh(integer,uuid,integer,integer,boolean,integer,integer)', 'EXECUTE')
  AND NOT has_function_privilege(role_name,
  'public.sync_tier_for_last_visit(timestamptz)', 'EXECUTE'),
  role_name || ' cannot choose, claim or classify')
FROM unnest(ARRAY['anon', 'authenticated']) role_name;
SELECT ok(has_function_privilege('service_role',
  'public.get_player_roster_refresh_candidates(integer[],integer,integer,boolean,integer,integer)', 'EXECUTE')
  AND has_function_privilege('service_role',
  'public.try_begin_player_roster_refresh(integer,uuid,integer,integer,boolean,integer,integer)', 'EXECUTE'),
  'the server can choose and claim');
SELECT ok(NOT has_function_privilege('anon', 'public.recalculate_sync_tiers()', 'EXECUTE'),
  'replacing the tier job did not reopen it to anon');
SELECT is(
  (SELECT count(*)::integer FROM pg_proc
   WHERE pronamespace = 'public'::regnamespace
     AND proname IN ('get_player_roster_refresh_candidates', 'try_begin_player_roster_refresh')),
  2, 'each function has one version, so calls without tier waits stay unambiguous');

SELECT * FROM finish();
ROLLBACK;
