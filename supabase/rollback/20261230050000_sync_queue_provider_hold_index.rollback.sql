BEGIN;
SET LOCAL lock_timeout = '5s';
DROP INDEX IF EXISTS public.idx_sync_queue_provider_hold;
DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261230050000';
COMMIT;
