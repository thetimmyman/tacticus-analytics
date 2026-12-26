-- Season recap posts: which destinations are due, that each is claimed once per
-- season, and that a failed attempt is retried a limited number of times.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(21);

SELECT is((SELECT count(*)::integer FROM supabase_migrations.schema_migrations
  WHERE version = '20261226150000' AND name = 'season_recap_posts'), 1,
  'the season recap posts migration is recorded');
SELECT ok(NOT has_table_privilege('anon', 'public.season_recap_posts', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.season_recap_posts', 'SELECT')
  AND NOT has_table_privilege('service_role', 'public.season_recap_posts', 'DELETE'),
  'only the server reads the table, and it cannot delete history');
SELECT ok(NOT has_function_privilege('anon', 'public.claim_season_recap_post()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.claim_season_recap_post()', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.claim_season_recap_post()', 'EXECUTE'),
  'only the server claims a post');

DELETE FROM public.webhook_config WHERE webhook_type = 'season_summary';
DELETE FROM public.season_calendar WHERE ends_at > now() - interval '3 days';
INSERT INTO public.season_calendar (season_id, starts_at, ends_at) VALUES
  (990001, now() - interval '30 days', now() - interval '17 days'),
  (990002, now() - interval '14 days', now() - interval '1 hour'),
  (990003, now() + interval '23 hours', now() + interval '14 days');

INSERT INTO public.clusters (id, cluster_code, display_name, is_active) VALUES
  ('00000000-0000-4000-8000-00000000c001', 'RECAP-C', 'Recap cluster', true);
INSERT INTO public.guild_config
  (guild_code, display_name, enabled, auto_sync_enabled, last_successful_sync, cluster_code)
VALUES
  ('RECAP-A', 'Recap A', true, true, now(), NULL),
  ('RECAP-LATE', 'Recap late', true, true, now() - interval '2 hours', NULL),
  ('RECAP-OFF', 'Recap off', false, true, now(), NULL),
  ('RECAP-C1', 'Recap one', true, true, now(), 'RECAP-C'),
  ('RECAP-C2', 'Recap two', true, true, now() - interval '2 hours', 'RECAP-C');

SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'nothing is due without a destination');

INSERT INTO public.webhook_config
  (id, webhook_type, webhook_url, enabled, guild_code, cluster_id, thread_id) VALUES
  ('00000000-0000-4000-8000-00000000e001', 'season_summary', 'https://discord.com/api/webhooks/1001/PLACEHOLDER-token-a', true, 'RECAP-A', NULL, '42'),
  ('00000000-0000-4000-8000-00000000e002', 'season_summary', 'https://discord.com/api/webhooks/1001/PLACEHOLDER-token-late', true, 'RECAP-LATE', NULL, NULL),
  ('00000000-0000-4000-8000-00000000e003', 'season_summary', 'https://discord.com/api/webhooks/1001/PLACEHOLDER-token-off', true, 'RECAP-OFF', NULL, NULL),
  ('00000000-0000-4000-8000-00000000e004', 'season_summary', 'https://discord.com/api/webhooks/1001/PLACEHOLDER-token-c', true, NULL, '00000000-0000-4000-8000-00000000c001', NULL),
  ('00000000-0000-4000-8000-00000000e005', 'season_summary', 'https://discord.com/api/webhooks/1001/PLACEHOLDER-token-none', true, NULL, NULL, NULL),
  ('00000000-0000-4000-8000-00000000e006', 'herald', 'https://discord.com/api/webhooks/1001/PLACEHOLDER-token-h', true, 'RECAP-A', NULL, NULL);

SELECT results_eq(
  $$SELECT season_id, guild_code, cluster_id, webhook_id, thread_id, attempt
    FROM public.claim_season_recap_post()$$,
  $$VALUES (990002, 'RECAP-A'::text, NULL::uuid,
    '00000000-0000-4000-8000-00000000e001'::uuid, '42'::text, 1::smallint)$$,
  'a synced guild is claimed for the season that just ended');
SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'a running post is not claimed twice, and nothing else is ready');

UPDATE public.season_recap_posts SET claimed_at = now() - interval '16 minutes'
  WHERE guild_code = 'RECAP-A';
SELECT is((SELECT attempt::integer FROM public.claim_season_recap_post()), 2,
  'an unfinished post is claimed again after 15 minutes');

UPDATE public.season_recap_posts
  SET claimed_at = now() - interval '16 minutes', attempts = 5
  WHERE guild_code = 'RECAP-A';
SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'the fifth attempt is the last');

UPDATE public.season_recap_posts
  SET attempts = 1, outcome = 'posted', finished_at = now()
  WHERE guild_code = 'RECAP-A';
SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'a posted recap is never claimed again');

UPDATE public.guild_config SET last_successful_sync = now() - interval '55 minutes'
  WHERE guild_code = 'RECAP-LATE';
SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'a sync within ten minutes of the end may have missed the last battles');
UPDATE public.guild_config SET last_successful_sync = now() - interval '45 minutes'
  WHERE guild_code = 'RECAP-LATE';
SELECT is((SELECT guild_code FROM public.claim_season_recap_post()), 'RECAP-LATE',
  'a guild becomes due once it syncs after the season');

UPDATE public.guild_config SET last_successful_sync = now()
  WHERE guild_code = 'RECAP-C2';
SELECT is((SELECT cluster_id FROM public.claim_season_recap_post()),
  '00000000-0000-4000-8000-00000000c001'::uuid,
  'a cluster is due once all of its guilds have synced');

DELETE FROM public.season_recap_posts WHERE cluster_id IS NOT NULL;
UPDATE public.guild_config SET last_successful_sync = now() - interval '20 days'
  WHERE guild_code = 'RECAP-C2';
UPDATE public.season_calendar SET ends_at = now() - interval '11 hours'
  WHERE season_id = 990002;
SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'a cluster waits for a guild that has not synced');
UPDATE public.season_calendar SET ends_at = now() - interval '13 hours'
  WHERE season_id = 990002;
SELECT is((SELECT cluster_id FROM public.claim_season_recap_post()),
  '00000000-0000-4000-8000-00000000c001'::uuid,
  'after 12 hours a cluster posts without it');

DELETE FROM public.season_recap_posts;
UPDATE public.clusters SET is_active = false WHERE cluster_code = 'RECAP-C';
UPDATE public.webhook_config SET enabled = false WHERE guild_code = 'RECAP-LATE';
SELECT is((SELECT guild_code FROM public.claim_season_recap_post()), 'RECAP-A',
  'the remaining destination is still due');
SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'a disabled webhook, guild or cluster is skipped');

DELETE FROM public.season_recap_posts;
UPDATE public.season_calendar SET ends_at = now() - interval '49 hours'
  WHERE season_id = 990002;
SELECT is((SELECT count(*)::integer FROM public.claim_season_recap_post()), 0,
  'a season that ended more than 48 hours ago is not posted');

SELECT throws_ok($$INSERT INTO public.season_recap_posts (season_id)
  VALUES (990002)$$, '23514', NULL, 'a post needs a guild or a cluster');
SELECT throws_ok($$INSERT INTO public.season_recap_posts (season_id, guild_code, outcome)
  VALUES (990002, 'RECAP-A', 'posted')$$, '23514', NULL,
  'an outcome carries the time it was reached');
INSERT INTO public.season_recap_posts (season_id, guild_code) VALUES (990002, 'RECAP-A');
SELECT throws_ok($$INSERT INTO public.season_recap_posts (season_id, guild_code)
  VALUES (990002, 'RECAP-A')$$, '23505', NULL,
  'one post per season and destination');
DELETE FROM public.webhook_config WHERE guild_code = 'RECAP-A';
DELETE FROM public.guild_config WHERE guild_code = 'RECAP-A';
SELECT is((SELECT count(*)::integer FROM public.season_recap_posts), 0,
  'removing a guild removes its posts');

SELECT finish();
ROLLBACK;
