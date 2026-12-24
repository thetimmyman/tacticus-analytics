-- target-db: general
-- Rollback: supabase/rollback/20261223210000_roster_refresh_by_sync_tier.rollback.sql
-- Background roster checks can wait longer for guilds whose members rarely open
-- this site. The caller supplies the waits and the database picks one per guild,
-- so choosing players and claiming them follow the same rule. Callers that
-- supply no extra waits get the same answers as before.
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Roster refresh tiers require the General database';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';

-- The one definition of a tier. It measures visits to this site, not play.
CREATE OR REPLACE FUNCTION public.sync_tier_for_last_visit(p_last_visit timestamptz)
RETURNS text
LANGUAGE sql STABLE
SET search_path = pg_catalog
AS $function$
  SELECT CASE
    WHEN p_last_visit > now() - interval '7 days' THEN 'active'
    WHEN p_last_visit > now() - interval '30 days' THEN 'warm'
    ELSE 'dormant'
  END
$function$;
ALTER FUNCTION public.sync_tier_for_last_visit(timestamptz) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_tier_for_last_visit(timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;

-- Same results as before, now read from the shared definition.
CREATE OR REPLACE FUNCTION public.recalculate_sync_tiers()
RETURNS TABLE(guild_code text, old_tier text, new_tier text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  WITH computed AS (
    SELECT
      gc.guild_code,
      gc.sync_tier AS current_tier,
      public.sync_tier_for_last_visit(max(pm.last_active_at)) AS computed_tier
    FROM guild_config gc
    LEFT JOIN player_mapping pm ON pm.guild_code = gc.guild_code AND pm.is_current = true
    WHERE gc.enabled = true
    GROUP BY gc.guild_code, gc.sync_tier
  )
  UPDATE guild_config gc
  SET sync_tier = c.computed_tier, updated_at = NOW()
  FROM computed c
  WHERE gc.guild_code = c.guild_code AND gc.sync_tier IS DISTINCT FROM c.computed_tier
  RETURNING gc.guild_code, c.current_tier, c.computed_tier;
END;
$function$;
ALTER FUNCTION public.recalculate_sync_tiers() OWNER TO postgres;

-- Replaced, not overloaded: with two versions PostgREST could not tell which
-- one a call without the new arguments means.
DROP FUNCTION IF EXISTS public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean);
DROP FUNCTION IF EXISTS public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean);

-- Never-attempted members come first, then the oldest attempts, whatever the
-- tier, so a quiet guild that falls due is not kept waiting by busier ones.
CREATE OR REPLACE FUNCTION public.get_player_roster_refresh_candidates(
  p_mapping_ids integer[],
  p_fresh_seconds integer,
  p_retry_seconds integer,
  p_require_enabled_guild boolean DEFAULT true,
  p_warm_fresh_seconds integer DEFAULT NULL,
  p_dormant_fresh_seconds integer DEFAULT NULL
) RETURNS SETOF integer
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  -- Quiet waits come as a pair and can only be longer than the normal one.
  IF p_mapping_ids IS NULL OR p_require_enabled_guild IS NULL OR cardinality(p_mapping_ids) > 10000
    OR EXISTS (SELECT FROM unnest(p_mapping_ids) id WHERE id IS NULL OR id <= 0)
    OR p_fresh_seconds IS NULL OR p_fresh_seconds NOT BETWEEN 60 AND 31536000
    OR p_retry_seconds IS NULL OR p_retry_seconds NOT BETWEEN 1 AND p_fresh_seconds
    OR (p_warm_fresh_seconds IS NULL) <> (p_dormant_fresh_seconds IS NULL)
    OR p_warm_fresh_seconds < p_fresh_seconds
    OR p_dormant_fresh_seconds NOT BETWEEN p_warm_fresh_seconds AND 31536000 THEN
    RAISE EXCEPTION 'Invalid roster selection' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH cohort AS MATERIALIZED (
    SELECT mapping.id, mapping.user_id, mapping.guild_code
    FROM public.player_mapping mapping
    WHERE mapping.id = ANY (p_mapping_ids) AND mapping.is_current IS TRUE
  ), guilds AS MATERIALIZED (
    SELECT guild.guild_code,
      guild.enabled IS TRUE AND guild.auto_sync_enabled IS TRUE AS syncing,
      CASE
        WHEN p_warm_fresh_seconds IS NULL
          OR guild.realtime_sync IS TRUE
          OR (guild.sync_tier IN ('warm', 'dormant')) IS NOT TRUE
        THEN p_fresh_seconds
        -- A stored tier can be out of date, so the shorter of the waits for that
        -- tier and for the guild's latest visit applies.
        ELSE (
          SELECT least(
            CASE guild.sync_tier
              WHEN 'dormant' THEN p_dormant_fresh_seconds
              ELSE p_warm_fresh_seconds
            END,
            CASE public.sync_tier_for_last_visit(max(member.last_active_at))
              WHEN 'dormant' THEN p_dormant_fresh_seconds
              WHEN 'warm' THEN p_warm_fresh_seconds
              ELSE p_fresh_seconds
            END
          )
          FROM public.player_mapping member
          WHERE member.guild_code = guild.guild_code AND member.is_current IS TRUE
        )
      END AS fresh_seconds
    FROM public.guild_config guild
    WHERE guild.guild_code IN (SELECT cohort.guild_code FROM cohort)
  )
  SELECT cohort.id
  FROM cohort
  LEFT JOIN guilds ON guilds.guild_code = cohort.guild_code
  LEFT JOIN public.player_roster_sync_state state
    ON state.player_mapping_id = cohort.id
    AND state.owner_user_id IS NOT DISTINCT FROM cohort.user_id
  WHERE (p_require_enabled_guild IS FALSE OR guilds.syncing IS TRUE)
    AND (state.snapshot_hash IS NULL OR state.verified_at IS NULL
      OR state.verified_at < statement_timestamp()
        - make_interval(secs => coalesce(guilds.fresh_seconds, p_fresh_seconds)))
    AND (state.attempted_at IS NULL
      OR state.attempted_at < statement_timestamp() - make_interval(secs => p_retry_seconds))
  ORDER BY state.attempted_at NULLS FIRST, cohort.id;
END;
$function$;
ALTER FUNCTION public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean, integer, integer) OWNER TO postgres;

-- Asks the selector again while holding the member's row, so a guild that woke
-- up, changed or was switched off since selection is judged as it is now.
CREATE OR REPLACE FUNCTION public.try_begin_player_roster_refresh(
  p_player_mapping_id integer,
  p_user_id uuid,
  p_fresh_seconds integer,
  p_retry_seconds integer,
  p_require_enabled_guild boolean,
  p_warm_fresh_seconds integer DEFAULT NULL,
  p_dormant_fresh_seconds integer DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  PERFORM 1 FROM public.player_mapping
  WHERE id = p_player_mapping_id AND is_current IS TRUE
    AND user_id IS NOT DISTINCT FROM p_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid roster owner' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.get_player_roster_refresh_candidates(
      ARRAY[p_player_mapping_id], p_fresh_seconds, p_retry_seconds,
      p_require_enabled_guild, p_warm_fresh_seconds, p_dormant_fresh_seconds
    )
  ) THEN
    RETURN 'null'::jsonb;
  END IF;
  RETURN public.begin_player_roster_refresh(p_player_mapping_id, p_user_id);
END;
$function$;
ALTER FUNCTION public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean, integer, integer) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean, integer, integer)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean, integer, integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean, integer, integer)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean, integer, integer)
  TO service_role;

DO $verify$
BEGIN
  IF (
    SELECT count(*) FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('get_player_roster_refresh_candidates', 'try_begin_player_roster_refresh')
  ) <> 2 THEN
    RAISE EXCEPTION 'Another version of a roster refresh function would make calls ambiguous';
  END IF;
END;
$verify$;

NOTIFY pgrst, 'reload schema';
COMMIT;
