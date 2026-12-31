-- The inputs text must change with every kind of row a member's achievements
-- are computed from, and only for that member.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(10);

-- Fixtures skip the ownership triggers, which are not under test here.
SET LOCAL session_replication_role = replica;
INSERT INTO auth.users (id) VALUES ('00000000-0000-4000-8000-000000941501');
INSERT INTO public.player_mapping
  (id, user_id, player_id, display_name, guild_code, role, is_current, created_at, updated_at)
VALUES
  (941501, '00000000-0000-4000-8000-000000941501', 'twai-1', 'Inputs member 1', 'TWAI', 'member', true, now(), now()),
  (941502, NULL, 'twai-2', 'Inputs member 2', 'TWAI', 'member', true, now(), now());
INSERT INTO public.hero_mappings (id, unit_id, display_name)
VALUES (941501, 'twai-hero-1', 'Inputs hero 1');

CREATE TEMP TABLE seen (step text, mapping_id integer, inputs text);
CREATE FUNCTION pg_temp.look(p_step text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO seen SELECT p_step, i.* FROM public.get_achievement_inputs(ARRAY[941501, 941502]) i
$$;
CREATE FUNCTION pg_temp.changed(p_before text, p_after text) RETURNS integer[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(a.mapping_id ORDER BY a.mapping_id), '{}')
  FROM seen b JOIN seen a USING (mapping_id)
  WHERE b.step = p_before AND a.step = p_after AND a.inputs IS DISTINCT FROM b.inputs
$$;

SELECT pg_temp.look('empty');
SELECT is((SELECT count(*) FROM seen), 2::bigint, 'each requested member gets one row');

INSERT INTO public."EOT_GR_data"
  ("Guild", "Season", "userId", "encounterId", "damageType", "damageDealt", "maxHp", "remainingHp", "startedOn")
VALUES ('TWAI', '1', 'twai-1', 0, 'Battle', 100, 1000, 900, '2026-01-01');
SELECT pg_temp.look('battle');
SELECT is(pg_temp.changed('empty', 'battle'), ARRAY[941501], 'a battle changes its player only');

UPDATE public."EOT_GR_data" SET "remainingHp" = NULL WHERE "userId" = 'twai-1';
SELECT pg_temp.look('unknown');
SELECT is(pg_temp.changed('battle', 'unknown'), ARRAY[941501], 'corrected boss health counts');

UPDATE public."EOT_GR_data" SET "remainingHp" = 0 WHERE "userId" = 'twai-1';
SELECT pg_temp.look('corrected');
SELECT is(pg_temp.changed('unknown', 'corrected'), ARRAY[941501], 'unknown health becoming zero counts');

UPDATE public."EOT_GR_data" SET "completedOn" = '2026-01-02' WHERE "userId" = 'twai-1';
SELECT pg_temp.look('completed');
SELECT is(pg_temp.changed('corrected', 'completed'), ARRAY[941501], 'a completed battle counts');

INSERT INTO public.guild_war_player_attempts
  (war_id, zone_id, guild_code, event_id, player_id, player_name, attempt_number, attempt_status)
VALUES ('twai-war', gen_random_uuid(), 'TWAI', gen_random_uuid(), 'twai-2', 'Inputs member 2', 1, 'completed');
SELECT pg_temp.look('war');
SELECT is(pg_temp.changed('completed', 'war'), ARRAY[941502], 'a new war changes its player only');

INSERT INTO public.player_roster (user_id, player_mapping_id, hero_mapping_id, rank_name, synced_at)
VALUES ('00000000-0000-4000-8000-000000941501', 941501, 941501, 'Stone 1', '2026-01-03');
SELECT pg_temp.look('roster');
SELECT is(pg_temp.changed('war', 'roster'), ARRAY[941501], 'a saved hero changes its owner only');

SELECT pg_temp.look('same');
SELECT is(pg_temp.changed('roster', 'same'), '{}'::integer[], 'nothing new leaves both unchanged');

SELECT is(
  has_function_privilege('authenticated', 'public.get_achievement_inputs(integer[])', 'EXECUTE')
    OR has_function_privilege('anon', 'public.get_achievement_inputs(integer[])', 'EXECUTE'),
  false, 'browsers cannot call it');
SELECT is(
  has_function_privilege('service_role', 'public.get_achievement_inputs(integer[])', 'EXECUTE'),
  true, 'the workers can');

SELECT * FROM finish();
ROLLBACK;
