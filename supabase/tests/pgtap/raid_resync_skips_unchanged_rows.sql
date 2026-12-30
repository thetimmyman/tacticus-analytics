BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(20);

-- A re-sync that opts in stores every real change and rewrites nothing else.

INSERT INTO public.clusters (id, cluster_code, display_name, created_at)
VALUES ('a2000000-0000-4000-8000-000000000001', 'TSTSKP', 'Test Skip Cluster', now());

INSERT INTO public.guild_config (id, guild_code, display_name, created_at, enabled)
VALUES (927200, 'TSKIP1', 'Test Skip Guild', now(), true);

SELECT is(
  (SELECT max(t.tgname::text COLLATE "C") FROM pg_trigger t
    WHERE t.tgrelid = 'public."EOT_GR_data"'::regclass AND NOT t.tgisinternal
      -- TRIGGER_TYPE_ROW (1) | TRIGGER_TYPE_BEFORE (2) | TRIGGER_TYPE_INSERT (4)
      AND t.tgtype & 7 = 7),
  'zz_eot_gr_data_skip_unchanged_resync',
  'the skip trigger fires after every other BEFORE INSERT row trigger'
);

SELECT ok(
  (SELECT 'plan_cache_mode=force_generic_plan' = ANY (p.proconfig) FROM pg_proc p
    WHERE p.oid = 'public.eot_gr_data_skip_unchanged_resync()'::regprocedure),
  'the lookup keeps its by-key plan when a new season is missing from statistics'
);

-- One sync payload, sent as the edge writer sends it.
CREATE TEMP TABLE payload (n integer PRIMARY KEY, name text, max_hp bigint, hero text);
INSERT INTO payload VALUES (1, 'Tester One', 1800000, 'a,b'), (2, 'Tester Two', 1800000, NULL);

CREATE FUNCTION pg_temp.resync() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  v_count integer;
BEGIN
  INSERT INTO public."EOT_GR_data" (
    "Guild", "Season", "displayName", "Name", "damageType", "damageDealt",
    "loopIndex", "tier", "set", "maxHp", "remainingHp", "startedOn", "completedOn",
    "encounterId", "rarity", "userId", "encounterIndex", "encounterType", "heroDetails")
  SELECT 'TSKIP1', '98', p.name, 'TanGida', 'Battle', 100000 + p.n, 0, 6, 0, p.max_hp, 0,
         '2030-01-01T00:00:00Z', '2030-01-01T00:01:00Z', 1, 'Mythic', 'tskip-p' || p.n, 1,
         'SideBoss', p.hero
    FROM pg_temp.payload p
  ON CONFLICT ("Guild", "Season", "userId", "encounterId", "startedOn", "completedOn", "damageDealt", "damageType")
  DO UPDATE SET
    "displayName" = EXCLUDED."displayName", "maxHp" = EXCLUDED."maxHp",
    "heroDetails" = EXCLUDED."heroDetails", "rarity" = EXCLUDED."rarity";
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE FUNCTION pg_temp.versions() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(ctid::text || ':' || xmax::text, ',' ORDER BY "userId")
    FROM public."EOT_GR_data" WHERE "Guild" = 'TSKIP1'
$$;

SELECT set_config('request.headers', '{"x-skip-unchanged-rows":"1"}', true);

SELECT is(pg_temp.resync(), 2, 'new rows are inserted');

CREATE TEMP TABLE before_skip AS SELECT pg_temp.versions() AS v;

SELECT is(pg_temp.resync(), 0, 'an identical re-sync writes nothing');
SELECT is(pg_temp.versions(), (SELECT v FROM before_skip), 'the stored rows are neither replaced nor locked');

-- Without the header, the previous behaviour is unchanged.
SELECT set_config('request.headers', '', true);
SELECT is(pg_temp.resync(), 2, 'an empty header setting rewrites every conflicting row');
SELECT set_config('request.headers', '{"x-client-info":"test"}', true);
SELECT is(pg_temp.resync(), 2, 'another writer still rewrites and counts every conflicting row');

SELECT set_config('request.headers', '{"x-skip-unchanged-rows":"1"}', true);

UPDATE payload SET max_hp = 1900000 WHERE n = 1;
SELECT is(pg_temp.resync(), 1, 'a corrected value is written, and only that row');
SELECT is(
  (SELECT "maxHp" FROM public."EOT_GR_data" WHERE "userId" = 'tskip-p1'), 1900000::bigint,
  'the correction is stored');

UPDATE payload SET name = 'Renamed Two' WHERE n = 2;
SELECT is(pg_temp.resync(), 1, 'a new display name is written');

UPDATE payload SET hero = 'c' WHERE n = 2;
SELECT is(pg_temp.resync(), 1, 'a value replacing null is written');

UPDATE payload SET hero = NULL WHERE n = 2;
SELECT is(pg_temp.resync(), 1, 'null replacing a value is written');

-- Cluster change: the payload is the same, the cluster trigger's result is not.
ALTER TABLE public.guild_config DISABLE TRIGGER USER;
UPDATE public.guild_config
   SET cluster_code = 'TSTSKP', cluster_id = 'a2000000-0000-4000-8000-000000000001', is_cluster = true
 WHERE guild_code = 'TSKIP1';
ALTER TABLE public.guild_config ENABLE TRIGGER USER;

SELECT is(pg_temp.resync(), 2, 'a cluster change the stored rows lack is written');
SELECT is(
  (SELECT count(*)::integer FROM public."EOT_GR_data" WHERE "Guild" = 'TSKIP1' AND cluster_code = 'TSTSKP'),
  2, 'the rows carry the new cluster');
SELECT is(pg_temp.resync(), 0, 'and the next re-sync writes nothing again');

-- Erasure recorded after the row was stored: the insert trigger's tombstone differs.
INSERT INTO public.battle_row_erasures (player_key, erased_at, erased_season, tombstone)
VALUES ('tskip-p1', '2031-01-01T00:00:00Z', 99, '[DELETED_USER_1924992000000]');

SELECT is(pg_temp.resync(), 1, 'an erased player''s stored name is overwritten');
SELECT is(
  (SELECT "displayName" FROM public."EOT_GR_data" WHERE "userId" = 'tskip-p1'),
  '[DELETED_USER_1924992000000]', 'with the tombstone');
SELECT is(pg_temp.resync(), 0, 'the upstream name sent again changes nothing');

INSERT INTO payload VALUES (3, 'Tester Three', 1800000, NULL);
SELECT is(pg_temp.resync(), 1, 'a new battle among unchanged ones is inserted alone');
SELECT is(
  (SELECT count(*)::integer FROM public."EOT_GR_data" WHERE "Guild" = 'TSKIP1'),
  3, 'no row is duplicated or lost');

SELECT * FROM finish();

ROLLBACK;
