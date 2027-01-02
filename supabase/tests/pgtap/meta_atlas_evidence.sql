-- Stored lineup evidence: weak runs count, kills do not, each player counts once,
-- and damage is compared at the same hero power and player strength.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(11);

SELECT ok(
  NOT has_function_privilege('anon', 'public._get_meta_atlas_evidence(text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public._get_meta_atlas_evidence(text)', 'EXECUTE'),
  'callers cannot run the evidence query themselves'
);

-- Twelve invented players, hero power 1,000 to 12,000, damage exactly 100 per
-- power. One of them attacks 50 more times.
CREATE FUNCTION pg_temp.attack(p_player integer, p_damage bigint, p_left bigint, p_heroes text)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO public."EOT_GR_data" (
    "Guild", "encounterId", "encounterIndex", "damageType", "heroDetails",
    "type", "unitId", rarity, set, "Season", "damageDealt", "remainingHp", "userId")
  VALUES ('synthetic-guild', 1, 0, 'Battle', p_heroes, 'SyntheticBoss',
    'SyntheticBossUnit', 'Legendary', 1, 'synthetic-season', p_damage, p_left,
    'synthetic-player-' || p_player)
$$;
CREATE FUNCTION pg_temp.heroes(p_team text, p_power integer) RETURNS text
LANGUAGE sql AS $$
  SELECT jsonb_agg(jsonb_build_object('unitId', 'zz' || p_team || i, 'power', p_power))::text
  FROM generate_series(1, 5) AS i
$$;
SELECT pg_temp.attack(g, g * 100000, 5000, pg_temp.heroes('Even', g * 1000))
FROM generate_series(1, 12) AS g;
SELECT pg_temp.attack(12, 1200000, 5000, pg_temp.heroes('Even', 12000))
FROM generate_series(1, 50);
SELECT pg_temp.attack(13, 9000, 5000, pg_temp.heroes('Even', 90));
SELECT pg_temp.attack(14, 9000000, 0, pg_temp.heroes('Even', 1000));
-- A team without hero power, and a row whose heroes are not valid JSON.
SELECT pg_temp.attack(g, 50000, 5000, '[{"unitId":"zzPlain"}]')
FROM generate_series(1, 12) AS g;
SELECT pg_temp.attack(1, 50000, 5000, 'not json');

SELECT lives_ok(
  $$SELECT public.refresh_meta_atlas_season('synthetic-season')$$,
  'a broken lineup does not stop the refresh'
);
CREATE TEMP VIEW even AS SELECT * FROM public.meta_atlas_data
WHERE season = 'synthetic-season' AND team_composition LIKE '%zzEven1%';

SELECT is((SELECT runs FROM even), 63::bigint, 'every battle that was not a kill counts');
SELECT is((SELECT weak_runs FROM even), 1::bigint, 'including the one under 10,000');
SELECT is((SELECT kills FROM even), 1::bigint, 'kills are counted apart');
SELECT is((SELECT players FROM even), 13::bigint, 'each player counts once');
SELECT is((SELECT power_slope FROM even), 1.00, 'damage that follows power has slope 1');
SELECT ok(
  (SELECT typical_low = typical_high AND typical_damage = 100 * reference_power FROM even),
  'players who differ only in power are equal once adjusted'
);
SELECT is(
  (SELECT count(*) FROM public.meta_atlas_data
   WHERE season = 'synthetic-season' AND attack_count = 12 AND typical_damage IS NULL),
  1::bigint, 'a team without known power keeps empty evidence'
);
SELECT public.refresh_meta_atlas_season('synthetic-season') \g /dev/null
SELECT is(
  (SELECT rows_affected FROM public.refresh_meta_atlas_season('synthetic-season')),
  0::bigint, 'a repeated refresh writes nothing'
);

-- Players 1 to 6 always do twice the damage of 7 to 12. Only they use the
-- second lineup, so its plain median is 1.41 times the first one's.
INSERT INTO public."EOT_GR_data" (
  "Guild", "encounterId", "encounterIndex", "damageType", "heroDetails",
  "type", "unitId", rarity, set, "Season", "damageDealt", "remainingHp", "userId")
SELECT 'synthetic-guild', 1, 0, 'Battle', pg_temp.heroes(team, 1000),
  'SyntheticBoss', 'SyntheticBossUnit', 'Legendary', tier, 'synthetic-strength',
  CASE WHEN g <= 6 THEN 200000 ELSE 100000 END, 5000, 'synthetic-player-' || g
FROM generate_series(1, 12) AS g, generate_series(1, 4) AS tier,
  (VALUES ('Shared'), ('Strong')) AS t(team), generate_series(1, 2)
WHERE team = 'Shared' OR (g <= 6 AND tier = 1);
SELECT public.refresh_meta_atlas_season('synthetic-strength') \g /dev/null
SELECT ok(
  (SELECT max(typical_damage) FILTER (WHERE team_composition LIKE '%zzStrong1%')
     < 1.15 * max(typical_damage) FILTER (WHERE team_composition LIKE '%zzShared1%')
   FROM public.meta_atlas_data WHERE season = 'synthetic-strength' AND set_num = 1),
  'a lineup does not look better because stronger players use it'
);

SELECT * FROM finish();
ROLLBACK;
