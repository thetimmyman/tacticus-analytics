-- Covering index for the per-player raid history read by achievement evaluation
-- (app/lib/achievements/evaluate.ts), so visible heap pages are not read.
-- target-db: general
-- No transaction: CONCURRENTLY cannot run in one, and a plain build blocks writes.
-- It waits for all older transactions without blocking anyone; a short lock_timeout
-- would end that wait and leave an INVALID index.
SET lock_timeout = '30min';
SET statement_timeout = '30min';

-- A failed CONCURRENTLY build leaves an INVALID index IF NOT EXISTS would skip.
DO $guard$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_index
    WHERE indexrelid = to_regclass('public.idx_eot_gr_data_user_history')
      AND (NOT indisvalid OR NOT indisready)
  ) THEN
    RAISE EXCEPTION 'idx_eot_gr_data_user_history is INVALID (a previous concurrent build failed); run DROP INDEX CONCURRENTLY public.idx_eot_gr_data_user_history and re-apply';
  END IF;
END;
$guard$;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_eot_gr_data_user_history
  ON public."EOT_GR_data"
  USING btree ("userId", "startedOn" DESC)
  INCLUDE (
    "encounterType",
    "encounterId",
    "encounterIndex",
    "damageDealt",
    "damageType",
    "maxHp",
    "remainingHp",
    "Season",
    "completedOn"
  );

DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_index
    WHERE indexrelid = to_regclass('public.idx_eot_gr_data_user_history')
      AND indrelid = 'public."EOT_GR_data"'::regclass
      AND indisvalid AND indisready
      AND indnkeyatts = 2 AND indnatts = 11
  ) THEN
    RAISE EXCEPTION 'User raid history index did not verify';
  END IF;
END;
$verify$;
