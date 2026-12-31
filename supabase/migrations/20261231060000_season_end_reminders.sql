-- target-db: general
-- Rollback: supabase/rollback/20261231060000_season_end_reminders.rollback.sql
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Wrong database for season end reminders';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.webhook_config
  ADD COLUMN reminder_minutes smallint CHECK (reminder_minutes BETWEEN 15 AND 1440 AND reminder_minutes % 15 = 0),
  ADD COLUMN reminder_role_id text CHECK (reminder_role_id ~ '^[0-9]{17,20}$'),
  ADD CONSTRAINT season_end_guild_only CHECK (webhook_type <> 'season_end' OR
    (guild_code IS NOT NULL AND cluster_id IS NULL AND reminder_minutes IS NOT NULL)) NOT VALID;
GRANT SELECT (reminder_minutes, reminder_role_id) ON public.webhook_config TO authenticated;

CREATE TABLE public.season_end_reminders (
  guild_code text NOT NULL REFERENCES public.guild_config(guild_code) ON UPDATE CASCADE ON DELETE CASCADE,
  season_id integer NOT NULL REFERENCES public.season_calendar(season_id) ON DELETE CASCADE,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  retry boolean NOT NULL DEFAULT false,
  PRIMARY KEY (guild_code, season_id)
);
CREATE INDEX season_end_reminders_season_idx ON public.season_end_reminders (season_id);
ALTER TABLE public.season_end_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.season_end_reminders FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE (retry) ON public.season_end_reminders TO service_role;

-- Claim before sending. Only confirmed failures can reopen a claim.
-- No battle can start in the last 15 minutes of a season, so that is the
-- deadline to remind people of (SEASON_END_LOCKOUT_SECONDS in the app).
CREATE FUNCTION public.claim_season_end_reminder()
RETURNS TABLE (guild_code text, season_id integer, ends_at timestamptz,
               webhook_id uuid, role_id text, thread_id text)
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $function$
  WITH due AS (
    SELECT h.guild_code, s.season_id, c.closes_at AS ends_at, h.id, h.reminder_role_id, h.thread_id
    FROM public.webhook_config h
    JOIN public.guild_config g ON g.guild_code = h.guild_code AND g.enabled
    JOIN public.season_calendar s ON s.starts_at <= now()
    JOIN LATERAL (SELECT s.ends_at - interval '15 minutes' AS closes_at) c ON c.closes_at > now()
      AND c.closes_at <= now() + make_interval(mins => h.reminder_minutes)
    LEFT JOIN public.season_end_reminders r ON r.guild_code = h.guild_code AND r.season_id = s.season_id
    WHERE h.webhook_type = 'season_end' AND h.enabled AND h.cluster_id IS NULL
      AND nullif(btrim(h.webhook_url), '') IS NOT NULL
      AND (r.guild_code IS NULL OR (r.retry AND r.claimed_at <= now() - interval '10 minutes'))
    ORDER BY c.closes_at, h.id
    LIMIT 1 FOR UPDATE OF h SKIP LOCKED
  ), taken AS (
    INSERT INTO public.season_end_reminders AS prev (guild_code, season_id)
    SELECT d.guild_code, d.season_id FROM due d
    ON CONFLICT (guild_code, season_id) DO UPDATE SET claimed_at = now(), retry = false
      WHERE prev.retry AND prev.claimed_at <= now() - interval '10 minutes'
    RETURNING 1
  )
  SELECT d.guild_code, d.season_id, d.ends_at, d.id, d.reminder_role_id, d.thread_id
  FROM due d CROSS JOIN taken;
$function$;
REVOKE ALL ON FUNCTION public.claim_season_end_reminder() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_season_end_reminder() TO service_role;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261231060000', 'season_end_reminders');
NOTIFY pgrst, 'reload schema';
COMMIT;
