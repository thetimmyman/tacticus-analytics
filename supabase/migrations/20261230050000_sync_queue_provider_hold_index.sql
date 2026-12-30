-- The provider-hold check before each provider call read the whole sync queue.
-- Few rows ever carry a hold, so index only those.
-- target-db: general
-- Rollback: supabase/rollback/20261230050000_sync_queue_provider_hold_index.rollback.sql
BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'The provider hold index requires the General database';
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- A plain build blocks queue writes, but only for one read of a small table.
CREATE INDEX IF NOT EXISTS idx_sync_queue_provider_hold
  ON public.sync_queue (guild_code)
  WHERE (progress ->> 'provider_hold_until') IS NOT NULL;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261230050000', 'sync_queue_provider_hold_index')
ON CONFLICT (version) DO NOTHING;

COMMIT;
