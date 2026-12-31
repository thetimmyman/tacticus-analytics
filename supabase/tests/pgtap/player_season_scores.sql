BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO extensions, public, pg_catalog;
SELECT plan(17);

INSERT INTO public.clusters (id, cluster_code, display_name)
VALUES ('00000000-0000-0000-0000-00000000aabb', 'SYNQ', 'Synthetic group');
INSERT INTO public.guild_config (guild_code, display_name, cluster_code, cluster_id)
VALUES ('SYNQ1', 'Sample', 'SYNQ', '00000000-0000-0000-0000-00000000aabb');
INSERT INTO public.player_mapping (player_id, guild_code, display_name, is_current, is_active)
VALUES ('synthetic-primary', 'SYNQ1', 'Current', true, true);

INSERT INTO public."EOT_GR_data"
  ("Guild", "Season", "userId", "displayName", "Name", rarity, set,
   "encounterId", "damageType", "damageDealt", "maxHp", "remainingHp", "loopIndex")
VALUES
  ('SYNQ1','9901','synthetic-primary','Before','Sample', 'Legendary',2,0,'Battle',150,500,350,0),
  ('SYNQ1','9901','synthetic-primary','Before','Sample', 'Legendary',2,0,'Battle',0,500,350,0),
  ('SYNQ1','9901','synthetic-primary','After','Sample', 'Legendary',2,0,'Battle',170,500,0,1),
  ('SYNQ1','9901','synthetic-visitor','Current','Sample', 'Legendary',2,0,'Battle',50,500,450,1),
  ('SYNQ1','9901','synthetic-third','Third','Sample', 'Legendary',2,0,'Battle',160,500,0,1),
  ('SYNQ1','9900','synthetic-primary','Previous','Sample', 'Legendary',2,0,'Battle',10,500,490,1),
  ('SYNQ1','9900','synthetic-a','Shared','Sample', 'Legendary',2,0,'Battle',30,500,470,1),
  ('SYNQ1','9900','synthetic-b','Shared','Sample', 'Legendary',2,0,'Battle',50,500,450,1);

CREATE TEMP TABLE sample_stats ON COMMIT DROP AS
SELECT public.get_player_stats_comprehensive('SYNQ1','9901','Current') AS doc;

SELECT ok((doc->>'totalDamage')::bigint = 320, 'the roster ID includes both aliases without including a namesake') FROM sample_stats;
SELECT ok((doc->>'tokensUsed')::int = 3 AND (doc#>>'{historicalTokens,9901}')::int = 3 AND (doc->>'crashes')::int = 1, 'all attempts consume tokens') FROM sample_stats;
SELECT ok((doc#>>'{historicalTokens,9900}')::int = 1, 'past token use is associated by player ID') FROM sample_stats;
SELECT ok((doc#>>'{bossStats,Sample_Legendary_2,avgDamage}')::numeric = 160, 'zero damage does not lower the scored mean') FROM sample_stats;
SELECT ok((doc->>'vsGuildAvg')::numeric = 60 AND (doc->>'vsClusterAvg')::numeric = 60, 'each benchmark counts two scored hits') FROM sample_stats;
SELECT ok((SELECT player_rank = 1 AND total_players = 3 FROM public.get_player_boss_rankings('Current','SYNQ1','SYNQ','9901')), 'ties use the same place and count a player once');
SELECT ok((SELECT player_rank = 1 FROM public.get_player_boss_rankings('Third','SYNQ1','SYNQ','9901')), 'a qualifying final hit alone is eligible');
SELECT ok((public.get_player_stats_comprehensive('SYNQ1','9901','Before')->>'totalDamage')::int = 320, 'a unique historical alias selects one ID across the season');
SELECT ok((public.get_player_stats_comprehensive('SYNQ1','9900','Shared')->>'tokensUsed')::int = 0, 'an ambiguous historical name never pools two players');

SELECT ok((SELECT sum(total_damage) = 320 AND sum(hit_count) = 2 AND sum(crash_count) = 1 AND count(DISTINCT loop_index) = 2
           FROM public.get_player_damage_by_boss_loop('SYNQ1','9901','Current')),
          'both loops follow the roster ID and exclude a namesake');
SELECT ok(NOT EXISTS (SELECT 1 FROM public.get_player_damage_by_boss_loop('SYNQ1','9900','Shared')),
          'ambiguous names produce no loop totals');

-- The cluster counts a player once, on their largest qualifying guild sample.
INSERT INTO public.guild_config (guild_code, display_name, cluster_code, cluster_id)
VALUES ('SYNQ2', 'Visitor guild', 'SYNQ', '00000000-0000-0000-0000-00000000aabb');
INSERT INTO public."EOT_GR_data"
  ("Guild", "Season", "userId", "displayName", "Name", rarity, set,
   "encounterId", "damageType", "damageDealt", "maxHp", "remainingHp", "loopIndex")
VALUES
  ('SYNQ1','9902','synthetic-moving','Earlier','Sample','Legendary',2,0,'Battle',100,500,400,0),
  ('SYNQ1','9902','synthetic-moving','Later','Sample','Legendary',2,0,'Battle',100,500,400,1),
  ('SYNQ1','9902','synthetic-moving','Later','Sample','Legendary',2,0,'Battle',0,500,400,1),
  ('SYNQ2','9902','synthetic-moving','Later','Sample','Legendary',2,0,'Battle',340,500,160,1),
  ('SYNQ2','9902','synthetic-moving','Later','Sample','Legendary',2,0,'Battle',10,500,0,1),
  ('SYNQ2','9902','synthetic-moving','Later','Sample','Legendary',2,0,'Battle',20,500,0,1),
  ('SYNQ1','9902','synthetic-peer','Later','Sample','Legendary',2,0,'Battle',200,500,300,0),
  ('SYNQ2','9902','synthetic-other','Other','Sample','Legendary',2,0,'Battle',60,500,440,0);

SET LOCAL ROLE service_role;
CREATE TEMP TABLE positions ON COMMIT DROP AS
SELECT r.* FROM (VALUES ('synthetic-moving','SYNQ1'), ('synthetic-moving','SYNQ2'),
                       ('synthetic-peer','SYNQ1'), ('synthetic-other','SYNQ2')) AS sample(uid, code)
CROSS JOIN LATERAL public.get_player_performance_in_cluster(sample.uid, sample.code, 'SYNQ', '9902') r;
RESET ROLE;
SELECT ok((SELECT cluster_rank = 2 AND total_players_in_cluster = 3 AND round(vs_cluster_pct, 1) = -37.5
           FROM positions WHERE player_name = 'synthetic-moving' AND guild_code = 'SYNQ1'),
          'the primary guild percentage and rank use the same attacks');
SELECT ok((SELECT guild_rank = 2 AND total_players_in_guild = 2 AND total_damage = 200 AND battle_count = 3
                  AND round(vs_guild_pct, 1) = -25
           FROM positions WHERE player_name = 'synthetic-moving' AND guild_code = 'SYNQ1'),
          'a renamed member keeps all local attempts without scoring the crash');
SELECT ok((SELECT cluster_rank = 0 AND guild_rank = 1 AND round(vs_cluster_pct, 1) = 112.5
           FROM positions WHERE player_name = 'synthetic-moving' AND guild_code = 'SYNQ2'),
          'the other guild keeps its own score without borrowing a cluster place');
SELECT ok((SELECT cluster_rank = 1 AND total_players_in_cluster = 3
           FROM positions WHERE player_name = 'synthetic-peer'),
          'a higher secondary score does not displace another member');
SELECT ok((SELECT cluster_rank = 3 AND total_players_in_cluster = 3
           FROM positions WHERE player_name = 'synthetic-other'),
          'a transfer cannot inflate the size of the ranked field');

-- A guild outside any cluster is not in the cluster's guild list, but keeps its own scores.
INSERT INTO public.guild_config (guild_code, display_name) VALUES ('SYNQ3', 'Unaffiliated guild');
INSERT INTO public."EOT_GR_data"
  ("Guild", "Season", "userId", "displayName", "Name", rarity, set,
   "encounterId", "damageType", "damageDealt", "maxHp", "remainingHp", "loopIndex")
VALUES ('SYNQ3','9902','synthetic-alone','Alone','Sample','Legendary',2,0,'Battle',70,500,430,0);

SET LOCAL ROLE service_role;
CREATE TEMP TABLE alone ON COMMIT DROP AS
SELECT * FROM public.get_player_performance_in_cluster('synthetic-alone', 'SYNQ3', '', '9902');
RESET ROLE;
SELECT ok((SELECT guild_rank = 1 AND total_players_in_guild = 1 AND total_damage = 70
                  AND cluster_rank = 0 AND total_players_in_cluster = 0
           FROM alone),
          'a guild without a cluster is ranked on its own attacks only');

SELECT * FROM finish();
ROLLBACK;
