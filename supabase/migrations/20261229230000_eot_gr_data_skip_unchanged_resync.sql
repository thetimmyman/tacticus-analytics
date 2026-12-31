-- target-db: general
-- With request header x-skip-unchanged-rows: 1, identical rows are dropped before the
-- conflict step; suppress_redundant_updates_trigger and WHERE lock (and log) them first.
-- Skipped rows are not returned, so the season reconcile must never send the header.
-- The zz_ name keeps this after every other BEFORE INSERT trigger.
-- CREATE TRIGGER briefly blocks writes (SHARE ROW EXCLUSIVE), not reads.
-- Rollback: supabase/rollback/20261229230000_eot_gr_data_skip_unchanged_resync.rollback.sql
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE OR REPLACE FUNCTION public.eot_gr_data_skip_unchanged_resync()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
-- A custom plan for a season too new for the statistics picks a season index
-- and reads the whole season for every row; the generic plan probes by key.
SET plan_cache_mode = force_generic_plan
AS $$
BEGIN
  -- The equalities are unique_battle_record_complete, the writers' conflict
  -- target. Whole rows are compared so a column added later cannot be missed.
  -- id and timestamp are fresh defaults here (the upsert never updates them
  -- for these writers) and season_num is not generated yet.
  IF EXISTS (
    SELECT 1
      FROM public."EOT_GR_data" e
     WHERE e."Guild" = NEW."Guild"
       AND e."Season" = NEW."Season"
       AND e."userId" = NEW."userId"
       AND e."encounterId" = NEW."encounterId"
       AND e."startedOn" = NEW."startedOn"
       AND e."completedOn" = NEW."completedOn"
       AND e."damageDealt" = NEW."damageDealt"
       AND e."damageType" = NEW."damageType"
       AND to_jsonb(e) - ARRAY['id', 'timestamp', 'season_num']
         = to_jsonb(NEW) - ARRAY['id', 'timestamp', 'season_num']
  ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.eot_gr_data_skip_unchanged_resync() IS
  'BEFORE INSERT on EOT_GR_data, only for requests with header x-skip-unchanged-rows: 1. Drops a row identical to the stored one so a re-sync does not rewrite it. Skipped rows are not returned or counted.';

REVOKE ALL ON FUNCTION public.eot_gr_data_skip_unchanged_resync() FROM PUBLIC;

CREATE OR REPLACE TRIGGER zz_eot_gr_data_skip_unchanged_resync
  BEFORE INSERT ON public."EOT_GR_data"
  FOR EACH ROW
  WHEN (
    nullif(current_setting('request.headers', true), '')::json
      ->> 'x-skip-unchanged-rows' = '1'
  )
  EXECUTE FUNCTION public.eot_gr_data_skip_unchanged_resync();

NOTIFY pgrst, 'reload schema';

COMMIT;
