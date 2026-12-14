-- The Meta Atlas refresh must rewrite a stored row when only its team text or
-- meta team label changed, so hero renames reach rows whose statistics held.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(7);

SELECT has_column('public', 'meta_atlas_data', 'damage_stddev',
  'meta_atlas_data carries the damage spread column');
SELECT has_column('public', 'meta_atlas_data', 'coef_variation',
  'meta_atlas_data carries the variation column');
SELECT ok(
  NOT has_function_privilege('anon', 'public.refresh_meta_atlas_season(text)', 'EXECUTE'),
  'anonymous callers cannot run the refresh'
);

-- Synthetic roster: two invented heroes, twelve distinct invented players.
INSERT INTO public.hero_mappings (id, unit_id, display_name)
VALUES
  (990001, 'zzSyntheticAlpha', 'Synthetic Alpha'),
  (990002, 'zzSyntheticBeta', 'Synthetic Beta');

INSERT INTO public."EOT_GR_data" (
  "Guild", "encounterId", "encounterIndex", "damageType", "heroDetails",
  "type", "unitId", rarity, set, "Season", "damageDealt", "remainingHp",
  "userId"
)
SELECT
  'synthetic-guild', 1, 0, 'Battle',
  '[{"unitId":"zzSyntheticAlpha"},{"unitId":"zzSyntheticBeta"}]',
  'SyntheticBoss', 'SyntheticBossUnit', 'Legendary', 1, 'synthetic-season',
  50000 + g * 100, 1000, 'synthetic-player-' || g
FROM generate_series(1, 12) AS g;

SELECT public.refresh_meta_atlas_season('synthetic-season');

SELECT is(
  (SELECT team_composition FROM public.meta_atlas_data WHERE season = 'synthetic-season'),
  'Synthetic Alpha, Synthetic Beta',
  'the first refresh stores the team under the current hero names'
);

UPDATE public.hero_mappings SET display_name = 'Synthetic Gamma'
WHERE unit_id = 'zzSyntheticAlpha';

SELECT is(
  (SELECT rows_affected FROM public.refresh_meta_atlas_season('synthetic-season')),
  1::bigint,
  'a refresh after a rename rewrites the row even though its statistics held'
);

SELECT is(
  (SELECT team_composition FROM public.meta_atlas_data WHERE season = 'synthetic-season'),
  'Synthetic Beta, Synthetic Gamma',
  'the stored team text follows the rename'
);

SELECT is(
  (SELECT rows_affected FROM public.refresh_meta_atlas_season('synthetic-season')),
  0::bigint,
  'a refresh with nothing changed still writes no rows'
);

SELECT * FROM finish();
ROLLBACK;
