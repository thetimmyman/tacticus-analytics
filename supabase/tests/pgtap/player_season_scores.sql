BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO extensions, public, pg_catalog;
SELECT plan(9);

INSERT INTO public.clusters (id, cluster_code, display_name)
VALUES ('00000000-0000-0000-0000-00000000aabb', 'SYNQ', 'Synthetic group');
INSERT INTO public.guild_config (guild_code, display_name, cluster_code, cluster_id)
VALUES ('SYNQ1', 'Sample', 'SYNQ', '00000000-0000-0000-0000-00000000aabb');
INSERT INTO public.player_mapping (player_id, guild_code, display_name, is_current, is_active)
VALUES ('synthetic-primary', 'SYNQ1', 'Current', true, true);

INSERT INTO public."EOT_GR_data"
  ("Guild", "Season", "userId", "displayName", "Name", rarity, set,
   "encounterId", "damageType", "damageDealt", "maxHp", "remainingHp")
VALUES
  ('SYNQ1','9901','synthetic-primary','Before','Sample', 'Legendary',2,0,'Battle',150,500,350),
  ('SYNQ1','9901','synthetic-primary','Before','Sample', 'Legendary',2,0,'Battle',0,500,350),
  ('SYNQ1','9901','synthetic-primary','After','Sample', 'Legendary',2,0,'Battle',170,500,0),
  ('SYNQ1','9901','synthetic-visitor','Current','Sample', 'Legendary',2,0,'Battle',50,500,450),
  ('SYNQ1','9901','synthetic-third','Third','Sample', 'Legendary',2,0,'Battle',160,500,0),
  ('SYNQ1','9900','synthetic-primary','Previous','Sample', 'Legendary',2,0,'Battle',10,500,490),
  ('SYNQ1','9900','synthetic-a','Shared','Sample', 'Legendary',2,0,'Battle',30,500,470),
  ('SYNQ1','9900','synthetic-b','Shared','Sample', 'Legendary',2,0,'Battle',50,500,450);

CREATE TEMP TABLE sample_stats ON COMMIT DROP AS
SELECT public.get_player_stats_comprehensive('SYNQ1','9901','Current') AS doc;

SELECT ok((doc->>'totalDamage')::bigint = 320, 'the roster ID includes both aliases without including a namesake') FROM sample_stats;
SELECT ok((doc->>'tokensUsed')::int = 3 AND (doc->>'crashes')::int = 1, 'all attempts consume tokens') FROM sample_stats;
SELECT ok((doc#>>'{historicalTokens,9900}')::int = 1, 'past token use is associated by player ID') FROM sample_stats;
SELECT ok((doc#>>'{bossStats,Sample_Legendary_2,avgDamage}')::numeric = 160, 'zero damage does not lower the scored mean') FROM sample_stats;
SELECT ok((doc->>'vsGuildAvg')::numeric = 60 AND (doc->>'vsClusterAvg')::numeric = 60, 'each benchmark counts two scored hits') FROM sample_stats;
SELECT ok((SELECT player_rank = 1 AND total_players = 3 FROM public.get_player_boss_rankings('Current','SYNQ1','SYNQ','9901')), 'ties use the same place and count a player once');
SELECT ok((SELECT player_rank = 1 FROM public.get_player_boss_rankings('Third','SYNQ1','SYNQ','9901')), 'a qualifying final hit alone is eligible');
SELECT ok((public.get_player_stats_comprehensive('SYNQ1','9901','Before')->>'totalDamage')::int = 320, 'a unique historical alias selects one ID across the season');
SELECT ok((public.get_player_stats_comprehensive('SYNQ1','9900','Shared')->>'tokensUsed')::int = 0, 'an ambiguous historical name never pools two players');

SELECT * FROM finish();
ROLLBACK;
