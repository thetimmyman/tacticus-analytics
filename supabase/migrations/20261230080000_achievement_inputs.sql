-- One short text per member that changes whenever the stored rows their
-- achievements are computed from do. A raid sync can then skip every member
-- with nothing new instead of reading each full battle history.
-- target-db: general
-- Rollback: supabase/rollback/20261230080000_achievement_inputs.rollback.sql
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Achievement inputs require the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- The raid part reads only columns of idx_eot_gr_data_user_history.
CREATE FUNCTION public.get_achievement_inputs(p_mapping_ids integer[])
RETURNS TABLE (mapping_id integer, inputs text)
LANGUAGE sql
STABLE
SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT pm.id, jsonb_build_array(raid.stats, war.stats, roster.stats)::text
  FROM public.player_mapping pm
  CROSS JOIN LATERAL (
    SELECT jsonb_build_array(count(*), sum(b."damageDealt"), sum(b."remainingHp"), sum(b."maxHp"),
      count(b."remainingHp"), count(b."completedOn"), extract(epoch FROM max(b."startedOn"))) AS stats
    FROM public."EOT_GR_data" b WHERE b."userId" = pm.player_id
  ) raid
  CROSS JOIN LATERAL (
    SELECT count(DISTINCT a.war_id) AS stats
    FROM public.guild_war_player_attempts a WHERE a.player_id = pm.player_id
  ) war
  CROSS JOIN LATERAL (
    SELECT jsonb_build_array(count(*), extract(epoch FROM max(r.synced_at))) AS stats
    FROM public.player_roster r WHERE r.user_id = pm.user_id OR r.player_mapping_id = pm.id
  ) roster
  WHERE pm.id = ANY (p_mapping_ids)
$function$;

COMMENT ON FUNCTION public.get_achievement_inputs(integer[]) IS
  'Fingerprint of the stored raid, war and roster rows behind each member''s achievements.';
REVOKE ALL ON FUNCTION public.get_achievement_inputs(integer[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_achievement_inputs(integer[]) TO service_role;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230080000', 'achievement_inputs')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
