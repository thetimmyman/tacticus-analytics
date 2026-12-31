BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(6);
DELETE FROM public.webhook_config WHERE webhook_type = 'season_end';
DELETE FROM public.season_calendar WHERE ends_at >= now() - interval '1 day';
INSERT INTO public.season_calendar (season_id, starts_at, ends_at)
VALUES (990005, now() - interval '10 days', now() + interval '105 minutes');
INSERT INTO public.guild_config (guild_code, display_name, enabled)
VALUES ('PING-A', 'Example A', true), ('PING-B', 'Example B', false);
INSERT INTO public.webhook_config (webhook_type, webhook_url, enabled, guild_code, reminder_minutes)
VALUES ('season_end', 'https://discord.com/api/webhooks/1001/PLACEHOLDER-a', true, 'PING-A', 60),
       ('season_end', 'https://discord.com/api/webhooks/1002/PLACEHOLDER-b', true, 'PING-B', 90);
SELECT is_empty('SELECT * FROM public.claim_season_end_reminder()', 'too early or guild disabled');
UPDATE public.webhook_config SET reminder_minutes = 90, enabled = false WHERE guild_code = 'PING-A';
SELECT is_empty('SELECT * FROM public.claim_season_end_reminder()', 'delivery off');
UPDATE public.webhook_config SET enabled = true WHERE guild_code = 'PING-A';
SELECT results_eq('SELECT guild_code, season_id, ends_at FROM public.claim_season_end_reminder()',
  $$VALUES ('PING-A'::text, 990005, now() + interval '90 minutes')$$,
  'due 90 minutes before the last battles can start');
SELECT is_empty('SELECT * FROM public.claim_season_end_reminder()', 'no duplicate');
UPDATE public.season_end_reminders SET retry = true, claimed_at = now() - interval '15 minutes';
SELECT is((SELECT count(*)::int FROM public.claim_season_end_reminder()), 1, 'retry after rejection');
DELETE FROM public.season_end_reminders;
UPDATE public.season_calendar SET ends_at = now() + interval '15 minutes' WHERE season_id = 990005;
SELECT is_empty('SELECT * FROM public.claim_season_end_reminder()', 'never send once battles are closed');
SELECT * FROM finish();
ROLLBACK;
