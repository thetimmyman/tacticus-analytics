-- A veteran has a battle in every one of the guild's last seasons.
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(6);

-- Fixtures skip the ownership triggers, which are not under test here.
SET LOCAL session_replication_role = replica;
CREATE FUNCTION pg_temp.played(p_guild text, p_name text, p_seasons integer[]) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public."EOT_GR_data"
    ("Guild", "Season", "userId", "displayName", "encounterId", "damageType", "damageDealt", "startedOn")
  SELECT p_guild, s::text, coalesce(p_name, 'nameless'), p_name, 0, 'Battle', 100 + n,
    timestamp '2026-01-01' + s * interval '14 days'
  FROM unnest(p_seasons) s, generate_series(1, 2) n
$$;

-- The guild missed season 99, and "99" sorts after "102" as text.
SELECT pg_temp.played('TVET-A', 'Always', ARRAY[96, 97, 98, 100, 101, 102]);
SELECT pg_temp.played('TVET-A', 'Last five', ARRAY[97, 98, 100, 101, 102]);
SELECT pg_temp.played('TVET-A', 'Missed one', ARRAY[96, 97, 98, 100, 102]);
SELECT pg_temp.played('TVET-A', 'Left', ARRAY[96, 97, 98, 100, 101]);
SELECT pg_temp.played('TVET-A', 'New', ARRAY[102]);
SELECT pg_temp.played('TVET-A', NULL, ARRAY[97, 98, 101, 102]);
SELECT pg_temp.played('TVET-A', 'Unknown', ARRAY[100]);
SELECT pg_temp.played('TVET-B', 'Always', ARRAY[99, 100, 101, 102]);
SELECT pg_temp.played('TVET-B', 'Last five', ARRAY[101, 102]);

SELECT results_eq(
  $q$ SELECT * FROM public.get_veteran_counts_by_guild(ARRAY['TVET-A', 'TVET-B', 'TVET-NONE'], 5) ORDER BY 1 $q$,
  $q$ VALUES ('TVET-A', 3), ('TVET-B', 0), ('TVET-NONE', 0) $q$,
  'all of the last five seasons count, and a guild with fewer has no veterans');
SELECT results_eq(
  $q$ SELECT * FROM public.get_veteran_counts_by_guild(ARRAY['TVET-A', 'TVET-B'], NULL) ORDER BY 1 $q$,
  $q$ VALUES ('TVET-A', 3), ('TVET-B', 0) $q$,
  'five seasons is the default');
SELECT results_eq(
  $q$ SELECT * FROM public.get_veteran_counts_by_guild(ARRAY['TVET-A', 'TVET-B'], 2) ORDER BY 1 $q$,
  $q$ VALUES ('TVET-A', 3), ('TVET-B', 2) $q$,
  'a shorter window counts each guild on its own');
SELECT results_eq(
  $q$ SELECT * FROM public.get_veteran_counts_by_guild(ARRAY['TVET-A'], 1) $q$,
  $q$ VALUES ('TVET-A', 5) $q$,
  'one season counts everyone in it');
SELECT results_eq(
  $q$ SELECT * FROM public.get_veteran_counts_by_guild(ARRAY['TVET-A'], 0) $q$,
  $q$ VALUES ('TVET-A', 0) $q$,
  'no seasons means no veterans');
SELECT results_eq(
  $q$ SELECT * FROM public.get_veteran_counts_by_guild(ARRAY['TVET-A', 'TVET-A'], 5) $q$,
  $q$ VALUES ('TVET-A', 3), ('TVET-A', 3) $q$,
  'a guild asked for twice is answered twice');

SELECT * FROM finish();
ROLLBACK;
