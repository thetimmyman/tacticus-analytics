-- target-db: general
-- No transaction: build concurrently so battle ingest remains writable.
SET lock_timeout = '5s';
SET statement_timeout = '180s';

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'TA partner war counters require postgres, got %', current_database();
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_index
    WHERE indexrelid = to_regclass('public.idx_ta_partner_counters_defender_units')
      AND (NOT indisvalid OR NOT indisready)
  ) THEN
    RAISE EXCEPTION 'Existing partner counter index build is not valid';
  END IF;
END;
$guard$;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ta_partner_counters_defender_units
  ON public.guild_war_battles USING gin (defender_units_json jsonb_path_ops);

DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_index
    WHERE indexrelid = to_regclass('public.idx_ta_partner_counters_defender_units')
      AND indrelid = 'public.guild_war_battles'::regclass
      AND indisvalid AND indisready
      AND pg_get_indexdef(indexrelid) LIKE '%USING gin (defender_units_json jsonb_path_ops)'
  ) THEN
    RAISE EXCEPTION 'Partner counter defender index did not verify';
  END IF;
END;
$verify$;
