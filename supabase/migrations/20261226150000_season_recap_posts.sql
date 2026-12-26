-- target-db: general
-- Rollback: supabase/rollback/20261226150000_season_recap_posts.rollback.sql
-- One row per season and Discord destination, so a season recap posts once.
-- The claim picks a destination whose season has just ended and whose raid data
-- was synced after the end, and takes it in one statement. A crashed or failed
-- attempt is free again after 15 minutes, up to five attempts.
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Season recap posts require the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE public.season_recap_posts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id  integer NOT NULL
               REFERENCES public.season_calendar(season_id) ON DELETE CASCADE,
  guild_code text
               REFERENCES public.guild_config(guild_code)
               ON UPDATE CASCADE ON DELETE CASCADE,
  cluster_id uuid
               REFERENCES public.clusters(id) ON DELETE CASCADE,
  attempts   smallint NOT NULL DEFAULT 1,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  -- NULL while an attempt is running or may be tried again.
  outcome    text,
  finished_at timestamptz,
  last_error text,
  CONSTRAINT season_recap_posts_scope_check
    CHECK (num_nonnulls(guild_code, cluster_id) = 1),
  CONSTRAINT season_recap_posts_outcome_check
    CHECK (outcome IN ('posted', 'empty', 'rejected')),
  CONSTRAINT season_recap_posts_finished_check
    CHECK ((outcome IS NULL) = (finished_at IS NULL)),
  CONSTRAINT season_recap_posts_error_check
    CHECK (char_length(last_error) <= 500),
  CONSTRAINT season_recap_posts_destination_key
    UNIQUE NULLS NOT DISTINCT (season_id, guild_code, cluster_id)
);

ALTER TABLE public.season_recap_posts OWNER TO postgres;
COMMENT ON TABLE public.season_recap_posts IS
  'Season recap delivery to Discord: one row per season and guild or cluster. Written by the server only.';

CREATE INDEX idx_season_recap_posts_guild_code
  ON public.season_recap_posts (guild_code) WHERE guild_code IS NOT NULL;
CREATE INDEX idx_season_recap_posts_cluster_id
  ON public.season_recap_posts (cluster_id) WHERE cluster_id IS NOT NULL;

ALTER TABLE public.season_recap_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.season_recap_posts
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.season_recap_posts TO service_role;

CREATE FUNCTION public.claim_season_recap_post()
RETURNS TABLE (
  post_id uuid,
  season_id integer,
  guild_code text,
  cluster_id uuid,
  webhook_id uuid,
  thread_id text,
  attempt smallint
)
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
#variable_conflict use_column
DECLARE
  due record;
  claimed record;
BEGIN
  FOR due IN
    SELECT season.season_id, hook.guild_code, hook.cluster_id, hook.id, hook.thread_id
    FROM public.season_calendar season
    JOIN public.webhook_config hook
      ON hook.webhook_type = 'season_summary'
     AND hook.enabled IS TRUE
     AND nullif(btrim(hook.webhook_url), '') IS NOT NULL
     AND num_nonnulls(hook.guild_code, hook.cluster_id) = 1
    WHERE season.ends_at <= now()
      AND season.ends_at > now() - interval '48 hours'
      AND (
        EXISTS (
          SELECT FROM public.guild_config guild
          WHERE guild.guild_code = hook.guild_code
            AND guild.enabled IS TRUE
            AND guild.last_successful_sync >= season.ends_at + interval '10 minutes'
        )
        OR EXISTS (
          SELECT FROM public.clusters cluster
          WHERE cluster.id = hook.cluster_id
            AND cluster.is_active IS TRUE
            AND (
              -- One guild that cannot sync must not hold up the others.
              season.ends_at <= now() - interval '12 hours'
              OR NOT EXISTS (
                SELECT FROM public.guild_config member
                WHERE member.cluster_code = cluster.cluster_code
                  AND member.enabled IS TRUE
                  AND member.auto_sync_enabled IS TRUE
                  AND (member.last_successful_sync IS NULL
                    OR member.last_successful_sync < season.ends_at + interval '10 minutes')
              )
            )
        )
      )
    ORDER BY season.ends_at, hook.created_at, hook.id
  LOOP
    INSERT INTO public.season_recap_posts AS post (season_id, guild_code, cluster_id)
    VALUES (due.season_id, due.guild_code, due.cluster_id)
    ON CONFLICT ON CONSTRAINT season_recap_posts_destination_key DO UPDATE
      SET attempts = post.attempts + 1, claimed_at = now()
      WHERE post.outcome IS NULL
        AND post.attempts < 5
        AND post.claimed_at < now() - interval '15 minutes'
    RETURNING post.id, post.attempts INTO claimed;

    IF FOUND THEN
      RETURN QUERY SELECT claimed.id, due.season_id, due.guild_code,
        due.cluster_id, due.id, due.thread_id, claimed.attempts;
      RETURN;
    END IF;
  END LOOP;
END;
$function$;

ALTER FUNCTION public.claim_season_recap_post() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.claim_season_recap_post()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_season_recap_post() TO service_role;

DO $verify$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class
           WHERE oid = 'public.season_recap_posts'::regclass) THEN
    RAISE EXCEPTION 'season_recap_posts must enable row level security';
  END IF;
  IF has_table_privilege('anon', 'public.season_recap_posts', 'SELECT')
     OR has_table_privilege('authenticated', 'public.season_recap_posts', 'SELECT')
     OR has_function_privilege('anon', 'public.claim_season_recap_post()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.claim_season_recap_post()', 'EXECUTE') THEN
    RAISE EXCEPTION 'season recap posts are for the server only';
  END IF;
END;
$verify$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261226150000', 'season_recap_posts')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
