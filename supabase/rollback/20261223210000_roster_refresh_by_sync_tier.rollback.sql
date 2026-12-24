-- Restore the previous application first: the current one sends arguments the
-- older functions do not have. Run this before the 20261015020000 rollback.
-- Roster data, attempts and stored tiers are kept.
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Roster refresh tiers require the General database';
  END IF;
END;
$guard$;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean, integer, integer);
DROP FUNCTION IF EXISTS public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean, integer, integer);

CREATE OR REPLACE FUNCTION public.get_player_roster_refresh_candidates(
  p_mapping_ids integer[],p_fresh_seconds integer,p_retry_seconds integer,
  p_require_enabled_guild boolean DEFAULT true
) RETURNS SETOF integer LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public AS $function$
BEGIN
  IF p_mapping_ids IS NULL OR p_require_enabled_guild IS NULL OR cardinality(p_mapping_ids)>10000
    OR EXISTS(SELECT FROM unnest(p_mapping_ids) id WHERE id IS NULL OR id<=0)
    OR p_fresh_seconds IS NULL OR p_fresh_seconds NOT BETWEEN 60 AND 31536000
    OR p_retry_seconds IS NULL OR p_retry_seconds NOT BETWEEN 1 AND p_fresh_seconds THEN
    RAISE EXCEPTION 'Invalid roster selection' USING ERRCODE='22023';
  END IF;
  RETURN QUERY SELECT mapping.id FROM public.player_mapping mapping
    LEFT JOIN public.player_roster_sync_state state
      ON state.player_mapping_id=mapping.id AND state.owner_user_id IS NOT DISTINCT FROM mapping.user_id
    WHERE mapping.id=ANY(p_mapping_ids) AND mapping.is_current IS TRUE
      AND (p_require_enabled_guild IS FALSE OR EXISTS(SELECT FROM public.guild_config guild
        WHERE guild.guild_code=mapping.guild_code AND guild.enabled IS TRUE AND guild.auto_sync_enabled IS TRUE))
      AND (state.snapshot_hash IS NULL OR state.verified_at IS NULL
        OR state.verified_at<statement_timestamp()-make_interval(secs=>p_fresh_seconds))
      AND (state.attempted_at IS NULL
        OR state.attempted_at<statement_timestamp()-make_interval(secs=>p_retry_seconds))
    ORDER BY state.attempted_at NULLS FIRST,mapping.id;
END $function$;
ALTER FUNCTION public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean) OWNER TO postgres;

CREATE OR REPLACE FUNCTION public.try_begin_player_roster_refresh(
  p_player_mapping_id integer,p_user_id uuid,p_fresh_seconds integer,
  p_retry_seconds integer,p_require_enabled_guild boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $function$
BEGIN
  PERFORM 1 FROM public.player_mapping WHERE id=p_player_mapping_id
    AND is_current IS TRUE AND user_id IS NOT DISTINCT FROM p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid roster owner' USING ERRCODE='22023'; END IF;
  IF NOT EXISTS (SELECT FROM public.get_player_roster_refresh_candidates(
    ARRAY[p_player_mapping_id],p_fresh_seconds,p_retry_seconds,p_require_enabled_guild)) THEN
    RETURN 'null'::jsonb;
  END IF;
  RETURN public.begin_player_roster_refresh(p_player_mapping_id,p_user_id);
END $function$;
ALTER FUNCTION public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_player_roster_refresh_candidates(integer[], integer, integer, boolean)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.try_begin_player_roster_refresh(integer, uuid, integer, integer, boolean)
  TO service_role;

CREATE OR REPLACE FUNCTION public.recalculate_sync_tiers() RETURNS TABLE(guild_code text, old_tier text, new_tier text)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  RETURN QUERY
  WITH guild_activity AS (
    SELECT
      gc.guild_code,
      gc.sync_tier as current_tier,
      count(*) FILTER (WHERE pm.last_active_at > NOW() - INTERVAL '7 days') as visitors_7d,
      count(*) FILTER (WHERE pm.last_active_at > NOW() - INTERVAL '30 days') as visitors_30d
    FROM guild_config gc
    LEFT JOIN player_mapping pm ON pm.guild_code = gc.guild_code AND pm.is_current = true
    WHERE gc.enabled = true
    GROUP BY gc.guild_code, gc.sync_tier
  ),
  computed AS (
    SELECT
      ga.guild_code,
      ga.current_tier,
      CASE
        WHEN ga.visitors_7d >= 1 THEN 'active'
        WHEN ga.visitors_30d >= 1 THEN 'warm'
        ELSE 'dormant'
      END as computed_tier
    FROM guild_activity ga
  )
  UPDATE guild_config gc
  SET sync_tier = c.computed_tier, updated_at = NOW()
  FROM computed c
  WHERE gc.guild_code = c.guild_code AND gc.sync_tier IS DISTINCT FROM c.computed_tier
  RETURNING gc.guild_code, c.current_tier, c.computed_tier;
END;
$$;
DROP FUNCTION IF EXISTS public.sync_tier_for_last_visit(timestamptz);

NOTIFY pgrst, 'reload schema';
COMMIT;
