-- A roster save must leave unchanged heroes untouched: not rewritten and not
-- locked, since a row lock is written to the log like a change.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(8);

-- Fixtures skip the ownership triggers, which are not under test here.
SET LOCAL session_replication_role = replica;
INSERT INTO auth.users (id) VALUES ('00000000-0000-4000-8000-000000931401');
INSERT INTO public.player_mapping
  (id, user_id, player_id, display_name, guild_code, role, is_current, created_at, updated_at)
VALUES
  (931401, '00000000-0000-4000-8000-000000931401', 'twrc-1', 'Snapshot member 1', 'TWRC', 'member', true, now(), now()),
  (931402, NULL, 'twrc-2', 'Snapshot member 2', 'TWRC', 'member', true, now(), now());
INSERT INTO public.hero_mappings (id, unit_id, display_name)
SELECT id, 'twrc-hero-' || id, 'Snapshot hero ' || id FROM generate_series(931401, 931403) id;
SET LOCAL session_replication_role = origin;

-- Stands in for begin_player_roster_refresh, then saves the given heroes.
CREATE FUNCTION pg_temp.save(p_mapping integer, p_rows jsonb) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  attempt uuid := gen_random_uuid();
  owner uuid;
BEGIN
  SELECT user_id INTO owner FROM public.player_mapping WHERE id = p_mapping;
  INSERT INTO public.player_roster_sync_state
    (player_mapping_id, owner_user_id, attempt_id, attempted_at)
  VALUES (p_mapping, owner, attempt, clock_timestamp())
  ON CONFLICT (player_mapping_id) DO UPDATE
    SET attempt_id = EXCLUDED.attempt_id, attempted_at = EXCLUDED.attempted_at, receipt = NULL;
  RETURN public.persist_player_roster_snapshot(p_mapping, owner, attempt, p_rows, NULL, true);
END $$;
CREATE FUNCTION pg_temp.roster(p_first_rank text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_agg(jsonb_build_object('hero_mapping_id', id,
    'rank_name', CASE WHEN id = 931401 THEN p_first_rank ELSE 'Stone 1' END))
  FROM generate_series(931401, 931403) id
$$;
-- A lock or an update by any save leaves xmax set on the stored row.
CREATE FUNCTION pg_temp.touched() RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.player_roster
  WHERE hero_mapping_id BETWEEN 931401 AND 931403 AND xmax::text <> '0'
$$;

SELECT is(pg_temp.save(931401, pg_temp.roster('Stone 1')) ->> 'upserted', '3',
  'a claimed roster is first saved in full');
SELECT is(pg_temp.save(931402, pg_temp.roster('Stone 1')) ->> 'upserted', '3',
  'an unclaimed roster is first saved in full');
SELECT is(
  pg_temp.save(931401, pg_temp.roster('Stone 1')) - 'complete',
  '{"status":"applied","upserted":0,"playerPowerUpdated":false,"unchanged":true}'::jsonb,
  'an unchanged claimed roster reports no writes');
SELECT is(pg_temp.save(931402, pg_temp.roster('Stone 1')) ->> 'unchanged', 'true',
  'an unchanged unclaimed roster reports no writes');
SELECT is(pg_temp.touched(), 0::bigint, 'unchanged heroes are not locked');
SELECT is(pg_temp.save(931401, pg_temp.roster('Stone 2')) ->> 'upserted', '1',
  'only the changed claimed hero is written');
SELECT is(pg_temp.save(931402, pg_temp.roster('Stone 2')) ->> 'upserted', '1',
  'only the changed unclaimed hero is written');
SELECT results_eq(
  $$SELECT hero_mapping_id, rank_name FROM public.player_roster
      WHERE hero_mapping_id BETWEEN 931401 AND 931403
      ORDER BY user_id NULLS LAST, hero_mapping_id$$,
  $$VALUES (931401, 'Stone 2'::text), (931402, 'Stone 1'), (931403, 'Stone 1'),
           (931401, 'Stone 2'), (931402, 'Stone 1'), (931403, 'Stone 1')$$,
  'the stored rosters match what was saved');

SELECT * FROM finish();
ROLLBACK;
