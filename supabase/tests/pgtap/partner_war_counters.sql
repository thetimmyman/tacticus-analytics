BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO extensions, public, pg_catalog;
SELECT plan(11);

SELECT ok(NOT has_function_privilege('anon','public.get_partner_war_counter_evidence(text[],integer,text,integer[],integer,text)','execute'), 'anon cannot execute');
SELECT ok(NOT has_function_privilege('authenticated','public.get_partner_war_counter_evidence(text[],integer,text,integer[],integer,text)','execute'), 'authenticated cannot execute');
SELECT ok(has_function_privilege('service_role','public.get_partner_war_counter_evidence(text[],integer,text,integer[],integer,text)','execute'), 'service role can execute');
SELECT ok(NOT has_function_privilege('service_role','public.partner_war_counter_board_conflict(uuid,text,text)','execute'), 'conflict helper not independently callable');

INSERT INTO public.hero_mappings (unit_id, game_id, category)
SELECT 'pcfixture' || n, 'pcfixturealias' || n, 'Hero' FROM generate_series(1,20) n;
INSERT INTO public.clusters (id, cluster_code, display_name, created_at)
VALUES ('66770000-0000-0000-0000-0000000000a0', 'PCF', 'Counter fixture', now());
INSERT INTO public.guild_config (id,guild_code,display_name,cluster_code,cluster_id,enabled)
VALUES (771301,'PC-A','Counter fixture A','PCF','66770000-0000-0000-0000-0000000000a0',true),
       (771302,'PC-B','Counter fixture B','PCF','66770000-0000-0000-0000-0000000000a0',true);
INSERT INTO public.guild_war_matches (war_id,guild_code,war_status,war_season,battlefield_level)
VALUES ('pc-war-1','PC-A','completed',900,3), ('pc-war-1','PC-B','completed',900,3),
       ('pc-war-2','PC-A','completed',900,3), ('pc-war-live','PC-A','active',901,3);
INSERT INTO public.guild_war_zones (id, war_id, guild_code, zone_number, zone_type, zone_status, board_id)
VALUES ('66770000-0000-0000-0000-000000000001','pc-war-1','PC-A',1,'outpost','completed','pcboard'),
       ('66770000-0000-0000-0000-000000000002','pc-war-2','PC-A',1,'outpost','completed','pcboard');
WITH samples AS (
  SELECT g, CASE WHEN g % 2=0 THEN 'pc-war-1' ELSE 'pc-war-2' END AS war,
    CASE WHEN g % 2=0 THEN '66770000-0000-0000-0000-000000000001'::uuid
      ELSE '66770000-0000-0000-0000-000000000002'::uuid END AS zone
  FROM generate_series(1,13) g
)
INSERT INTO public.guild_war_battles (
  event_id,war_id,zone_id,guild_code,attempt_status,attempt_result,is_guild_member,
  attacker_units_json,defender_units_json,attacker_player_name,score_earned)
SELECT ('66770000-0000-0000-0000-' || lpad(g::text,12,'0'))::uuid,
  war,zone,'PC-A','completed','win',true,
  (SELECT jsonb_agg(jsonb_build_object('heroKey','pcfixture' || x,'rank',12))
    FROM generate_series(CASE WHEN g=13 THEN 16 ELSE 11 END,CASE WHEN g=13 THEN 20 ELSE 15 END) x),
  (SELECT jsonb_agg(
    jsonb_build_object('unitId','pcfixturealias' || CASE WHEN x=5 AND g BETWEEN 7 AND 12 THEN 6 ELSE x END,
      'remainingHPAfter',CASE WHEN g=4 AND x=2 THEN 100 ELSE 0 END))
    FROM generate_series(1,5) x), 'Never expose this name',500
FROM samples;
INSERT INTO public.guild_war_battles (
  event_id,war_id,guild_code,attempt_status,attempt_result,is_guild_member,attacker_units_json,defender_units_json)
SELECT event_id,'pc-war-1','PC-B','completed','win',false,attacker_units_json,defender_units_json
FROM public.guild_war_battles WHERE event_id='66770000-0000-0000-0000-000000000002';
INSERT INTO public.guild_war_battles (
  event_id,war_id,guild_code,attempt_status,attempt_result,attacker_units_json,defender_units_json)
SELECT gen_random_uuid(),'pc-war-live','PC-A','completed','win',attacker_units_json,defender_units_json
FROM public.guild_war_battles WHERE event_id='66770000-0000-0000-0000-000000000001';

CREATE TEMP TABLE counter_receipt AS
SELECT public.get_partner_war_counter_evidence(
  ARRAY['pcfixture1','pcfixture2','pcfixture3','pcfixture4','pcfixture5'],3,'pcboard'
) AS r;
SELECT is((SELECT r->>'status' FROM counter_receipt),'ready','two supported cohorts');
SELECT is((SELECT r#>>'{exactDefensePooled,0,attempts}' FROM counter_receipt),'6','deduplicates mirror and omits active war and tiny lineup');
SELECT is((SELECT r#>>'{exactDefensePooled,0,captures}' FROM counter_receipt),'5','raw win with defender HP is not a capture');
SELECT is((SELECT r#>>'{relatedDefense4,0,attempts}' FROM counter_receipt),'6','four-hero matches remain separate');
SELECT is((SELECT r#>>'{fuzzyCandidates,0,totals,attempts}' FROM counter_receipt),'12','fuzzy rollup has counts, not a recorded build');
SELECT is((SELECT r->'lowSupportExactDefensePooled' FROM counter_receipt),'[]'::jsonb,'low-support builds are not exposed');
SELECT ok((SELECT r::text !~ 'Never expose|recordedAttack"|pc-war-|PC-A|66770000|[0-9]{4}-[0-9]{2}-[0-9]{2}T' FROM counter_receipt),'no identities, battle build, or timestamps');
SELECT * FROM finish();
ROLLBACK;
