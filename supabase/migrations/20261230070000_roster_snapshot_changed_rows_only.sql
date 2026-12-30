-- Send only missing or changed heroes to the roster upsert. ON CONFLICT locked
-- every stored hero of an unchanged roster and logged each lock. Also parse once.
-- Leaving rows out is safe: a user has one current mapping
-- (unique_current_user_profile) and every save holds that mapping's row lock.
-- target-db: general
-- Rollback: supabase/rollback/20261230070000_roster_snapshot_changed_rows_only.rollback.sql
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Roster snapshots require the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE OR REPLACE FUNCTION public.persist_player_roster_snapshot(p_player_mapping_id integer, p_user_id uuid, p_attempt_id uuid, p_rows jsonb, p_player_power bigint, p_complete boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  resolved_id integer:=p_player_mapping_id;
  mapping public.player_mapping%ROWTYPE;
  state public.player_roster_sync_state%ROWTYPE;
  canonical jsonb;
  content_hash text;
  changed integer:=0;
  power_changed integer:=0;
  snapshot_receipt jsonb;
  complete boolean;
  parsed public.player_roster[];
BEGIN
  IF resolved_id IS NULL OR p_attempt_id IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array'
    OR p_player_power<0 THEN
    RAISE EXCEPTION 'Invalid roster snapshot' USING ERRCODE='22023';
  END IF;
  IF jsonb_array_length(p_rows)>1000 THEN
    RAISE EXCEPTION 'Invalid roster snapshot' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(p_rows) r WHERE jsonb_typeof(r) IS DISTINCT FROM 'object') THEN
    RAISE EXCEPTION 'Invalid roster snapshot' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(p_rows) r,LATERAL jsonb_object_keys(r) k
    WHERE k NOT IN ('hero_mapping_id','rank_name','stars','progression_index','rarity','xp_level','active_ability_level','passive_ability_level','crit_item_id','crit_item_level','defensive_item_id','defensive_item_level','booster_item_id','booster_item_level')) THEN
    RAISE EXCEPTION 'Invalid roster snapshot' USING ERRCODE='22023';
  END IF;
  SELECT * INTO mapping FROM public.player_mapping WHERE id=resolved_id FOR UPDATE;
  IF NOT FOUND OR mapping.is_current IS NOT TRUE OR mapping.user_id IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Invalid roster owner' USING ERRCODE='22023';
  END IF;
  SELECT * INTO state FROM public.player_roster_sync_state WHERE player_mapping_id=resolved_id FOR UPDATE;
  IF NOT FOUND OR state.attempt_id<>p_attempt_id OR state.owner_user_id IS DISTINCT FROM p_user_id THEN
    RETURN jsonb_build_object('status','superseded','upserted',0,'playerPowerUpdated',false,'unchanged',false,'complete',false);
  END IF;
  IF state.receipt IS NOT NULL THEN
    RETURN state.receipt || jsonb_build_object('idempotent',true);
  END IF;
  parsed:=ARRAY(SELECT x FROM jsonb_populate_recordset(NULL::public.player_roster,p_rows) x);
  IF EXISTS (SELECT FROM unnest(parsed) r
    WHERE r.hero_mapping_id IS NULL OR r.hero_mapping_id<=0 OR r.rank_name IS NULL) OR
    (SELECT count(DISTINCT r.hero_mapping_id) FROM unnest(parsed) r)<>jsonb_array_length(p_rows) THEN
    RAISE EXCEPTION 'Invalid roster snapshot' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'hero_mapping_id',r.hero_mapping_id,
    'rank_name',r.rank_name,
    'stars',r.stars,
    'progression_index',r.progression_index,
    'rarity',r.rarity,
    'xp_level',r.xp_level,
    'active_ability_level',r.active_ability_level,
    'passive_ability_level',r.passive_ability_level,
    'crit_item_id',r.crit_item_id,
    'crit_item_level',r.crit_item_level,
    'defensive_item_id',r.defensive_item_id,
    'defensive_item_level',r.defensive_item_level,
    'booster_item_id',r.booster_item_id,
    'booster_item_level',r.booster_item_level
  ) ORDER BY r.hero_mapping_id),'[]'::jsonb) INTO canonical
    FROM unnest(parsed) r;
  content_hash:=encode(sha256(convert_to(jsonb_build_object(
    'owner',p_user_id,'mapping',resolved_id,'rows',canonical,'power',p_player_power
  )::text,'UTF8')),'hex');
  UPDATE public.player_mapping SET player_power=p_player_power,updated_at=clock_timestamp()
    WHERE id=resolved_id AND p_player_power IS NOT NULL AND player_power IS DISTINCT FROM p_player_power;
  GET DIAGNOSTICS power_changed=ROW_COUNT;
  IF p_user_id IS NOT NULL THEN
    INSERT INTO public.player_roster AS roster
      (user_id,player_mapping_id,hero_mapping_id,rank_name,stars,progression_index,rarity,xp_level,active_ability_level,passive_ability_level,crit_item_id,crit_item_level,defensive_item_id,defensive_item_level,booster_item_id,booster_item_level,synced_at)
    SELECT p_user_id,NULL,r.hero_mapping_id,r.rank_name,r.stars,r.progression_index,r.rarity,r.xp_level,r.active_ability_level,r.passive_ability_level,r.crit_item_id,r.crit_item_level,r.defensive_item_id,r.defensive_item_level,r.booster_item_id,r.booster_item_level,state.attempted_at
      FROM unnest(parsed) WITH ORDINALITY AS r
      LEFT JOIN public.player_roster e ON e.user_id=p_user_id AND e.hero_mapping_id=r.hero_mapping_id
    WHERE e.id IS NULL OR e.player_mapping_id<>resolved_id
      OR ROW(e.rank_name,e.stars,e.progression_index,e.rarity,e.xp_level,e.active_ability_level,e.passive_ability_level,e.crit_item_id,e.crit_item_level,e.defensive_item_id,e.defensive_item_level,e.booster_item_id,e.booster_item_level)
        IS DISTINCT FROM ROW(r.rank_name,r.stars,r.progression_index,r.rarity,r.xp_level,r.active_ability_level,r.passive_ability_level,r.crit_item_id,r.crit_item_level,r.defensive_item_id,r.defensive_item_level,r.booster_item_id,r.booster_item_level)
    ORDER BY r.ordinality
    ON CONFLICT (user_id,hero_mapping_id) DO UPDATE SET
      rank_name=EXCLUDED.rank_name,
      stars=EXCLUDED.stars,
      progression_index=EXCLUDED.progression_index,
      rarity=EXCLUDED.rarity,
      xp_level=EXCLUDED.xp_level,
      active_ability_level=EXCLUDED.active_ability_level,
      passive_ability_level=EXCLUDED.passive_ability_level,
      crit_item_id=EXCLUDED.crit_item_id,
      crit_item_level=EXCLUDED.crit_item_level,
      defensive_item_id=EXCLUDED.defensive_item_id,
      defensive_item_level=EXCLUDED.defensive_item_level,
      booster_item_id=EXCLUDED.booster_item_id,
      booster_item_level=EXCLUDED.booster_item_level,
      synced_at=EXCLUDED.synced_at
    WHERE ROW(roster.rank_name,roster.stars,roster.progression_index,roster.rarity,roster.xp_level,roster.active_ability_level,roster.passive_ability_level,roster.crit_item_id,roster.crit_item_level,roster.defensive_item_id,roster.defensive_item_level,roster.booster_item_id,roster.booster_item_level)
      IS DISTINCT FROM ROW(EXCLUDED.rank_name,EXCLUDED.stars,EXCLUDED.progression_index,EXCLUDED.rarity,EXCLUDED.xp_level,EXCLUDED.active_ability_level,EXCLUDED.passive_ability_level,EXCLUDED.crit_item_id,EXCLUDED.crit_item_level,EXCLUDED.defensive_item_id,EXCLUDED.defensive_item_level,EXCLUDED.booster_item_id,EXCLUDED.booster_item_level);
  ELSE
    INSERT INTO public.player_roster AS roster
      (user_id,player_mapping_id,hero_mapping_id,rank_name,stars,progression_index,rarity,xp_level,active_ability_level,passive_ability_level,crit_item_id,crit_item_level,defensive_item_id,defensive_item_level,booster_item_id,booster_item_level,synced_at)
    SELECT NULL,resolved_id,r.hero_mapping_id,r.rank_name,r.stars,r.progression_index,r.rarity,r.xp_level,r.active_ability_level,r.passive_ability_level,r.crit_item_id,r.crit_item_level,r.defensive_item_id,r.defensive_item_level,r.booster_item_id,r.booster_item_level,state.attempted_at
      FROM unnest(parsed) WITH ORDINALITY AS r
      LEFT JOIN public.player_roster e ON e.player_mapping_id=resolved_id AND e.hero_mapping_id=r.hero_mapping_id
    WHERE e.id IS NULL OR e.user_id IS NOT NULL
      OR ROW(e.rank_name,e.stars,e.progression_index,e.rarity,e.xp_level,e.active_ability_level,e.passive_ability_level,e.crit_item_id,e.crit_item_level,e.defensive_item_id,e.defensive_item_level,e.booster_item_id,e.booster_item_level)
        IS DISTINCT FROM ROW(r.rank_name,r.stars,r.progression_index,r.rarity,r.xp_level,r.active_ability_level,r.passive_ability_level,r.crit_item_id,r.crit_item_level,r.defensive_item_id,r.defensive_item_level,r.booster_item_id,r.booster_item_level)
    ORDER BY r.ordinality
    ON CONFLICT (player_mapping_id,hero_mapping_id) DO UPDATE SET
      rank_name=EXCLUDED.rank_name,
      stars=EXCLUDED.stars,
      progression_index=EXCLUDED.progression_index,
      rarity=EXCLUDED.rarity,
      xp_level=EXCLUDED.xp_level,
      active_ability_level=EXCLUDED.active_ability_level,
      passive_ability_level=EXCLUDED.passive_ability_level,
      crit_item_id=EXCLUDED.crit_item_id,
      crit_item_level=EXCLUDED.crit_item_level,
      defensive_item_id=EXCLUDED.defensive_item_id,
      defensive_item_level=EXCLUDED.defensive_item_level,
      booster_item_id=EXCLUDED.booster_item_id,
      booster_item_level=EXCLUDED.booster_item_level,
      synced_at=EXCLUDED.synced_at
    WHERE ROW(roster.rank_name,roster.stars,roster.progression_index,roster.rarity,roster.xp_level,roster.active_ability_level,roster.passive_ability_level,roster.crit_item_id,roster.crit_item_level,roster.defensive_item_id,roster.defensive_item_level,roster.booster_item_id,roster.booster_item_level)
      IS DISTINCT FROM ROW(EXCLUDED.rank_name,EXCLUDED.stars,EXCLUDED.progression_index,EXCLUDED.rarity,EXCLUDED.xp_level,EXCLUDED.active_ability_level,EXCLUDED.passive_ability_level,EXCLUDED.crit_item_id,EXCLUDED.crit_item_level,EXCLUDED.defensive_item_id,EXCLUDED.defensive_item_level,EXCLUDED.booster_item_id,EXCLUDED.booster_item_level);
  END IF;
  GET DIAGNOSTICS changed=ROW_COUNT;
  complete:=p_complete IS TRUE AND jsonb_array_length(p_rows)>0;
  snapshot_receipt:=jsonb_build_object('status','applied','upserted',changed,
    'playerPowerUpdated',power_changed>0,'unchanged',changed=0 AND power_changed=0,'complete',complete);
  UPDATE public.player_roster_sync_state SET
    snapshot_hash=CASE WHEN complete THEN content_hash END,
    verified_at=CASE WHEN complete THEN state.attempted_at ELSE verified_at END,
    receipt=snapshot_receipt
    WHERE player_mapping_id=resolved_id;
  RETURN snapshot_receipt;
END $function$
;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230070000', 'roster_snapshot_changed_rows_only')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
