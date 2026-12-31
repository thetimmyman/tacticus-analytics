BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(5);

-- A veteran has a damaging battle in each of the latest five seasons.

INSERT INTO public.guild_config (id, guild_code, display_name, created_at, enabled)
VALUES
  (931001, 'VET-ONE', 'Veteran One', now(), true),
  (931002, 'VET-TWO', 'Veteran Two', now(), true);

-- Each row: guild, player, first and last season, then the season that does not count.
INSERT INTO public."EOT_GR_data" (
  "Guild", "Season", "displayName", "damageType", "damageDealt",
  "startedOn", "completedOn", "encounterId", "userId", "encounterIndex"
)
SELECT f.guild, s::text, f.player,
       CASE WHEN s = f.bomb THEN 'Bomb' ELSE 'Battle' END,
       CASE WHEN s = f.zero THEN 0 ELSE 100 END,
       '2026-01-01 00:00:00+00'::timestamptz + (f.n * interval '1 hour') + (s * interval '1 second'),
       '2026-01-01 00:00:30+00'::timestamptz + (f.n * interval '1 hour') + (s * interval '1 second'),
       1, 'vet-' || f.n, 1
FROM (VALUES
  (1, 'VET-ONE', 'all five',     9990, 9994, NULL::int, NULL::int),
  (2, 'VET-ONE', 'all five too', 9989, 9994, NULL, NULL),
  (3, 'VET-ONE', 'four only',    9991, 9994, NULL, NULL),
  (4, 'VET-ONE', 'left early',   9989, 9993, NULL, NULL),
  (5, 'VET-ONE', 'zero damage',  9990, 9994, 9992, NULL),
  (6, 'VET-ONE', 'bombed once',  9990, 9994, NULL, 9991),
  (7, 'VET-ONE', NULL,           9990, 9994, NULL, NULL),
  (8, 'VET-TWO', 'all five',     9990, 9994, NULL, NULL)
) AS f(n, guild, player, first_season, last_season, zero, bomb)
CROSS JOIN LATERAL generate_series(f.first_season, f.last_season) AS s;

SELECT results_eq(
  $$SELECT guild_code, veteran_count FROM public.guild_veteran_counts(9994)
    WHERE guild_code LIKE 'VET-%' ORDER BY 1$$,
  $$VALUES ('VET-ONE', 2::bigint), ('VET-TWO', 1::bigint)$$,
  'only players who battled in all five seasons are counted');

SELECT set_eq(
  'SELECT guild_code, veteran_count FROM public.guild_veteran_counts(9994)',
  $$SELECT "Guild", count(DISTINCT "displayName")
    FROM (
      SELECT "Guild", "displayName"
      FROM public."EOT_GR_data"
      WHERE season_num BETWEEN 9990 AND 9994
        AND "damageType" = 'Battle' AND "damageDealt" > 0
      GROUP BY "Guild", "displayName"
      HAVING count(DISTINCT season_num) >= 5
    ) AS d
    WHERE "displayName" IS NOT NULL
    GROUP BY "Guild"$$,
  'the probes agree with counting all five seasons');

SELECT public.refresh_public_guild_snapshots();

SELECT results_eq(
  $$SELECT guild_code, veteran_count FROM public.public_guild_snapshots
    WHERE guild_code LIKE 'VET-%' ORDER BY 1$$,
  $$VALUES ('VET-ONE', 2), ('VET-TWO', 1)$$,
  'the snapshot refresh publishes the probed counts');

SELECT ok(
  strpos(pg_get_functiondef('public.refresh_public_guild_snapshots()'::regprocedure),
    'public.guild_veteran_counts(') > 0,
  'the snapshot refresh uses the probes');

SELECT ok(
  NOT has_function_privilege('anon', 'public.guild_veteran_counts(integer)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.guild_veteran_counts(integer)', 'EXECUTE'),
  'clients cannot call the veteran count');

SELECT * FROM finish();
ROLLBACK;
