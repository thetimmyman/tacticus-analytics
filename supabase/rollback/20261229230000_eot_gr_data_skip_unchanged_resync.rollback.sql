-- Safe with either edge-function version: without the trigger the header is
-- ignored and identical rows are rewritten as before.
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP TRIGGER IF EXISTS zz_eot_gr_data_skip_unchanged_resync ON public."EOT_GR_data";
DROP FUNCTION IF EXISTS public.eot_gr_data_skip_unchanged_resync();
DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20261229230000' AND name = 'eot_gr_data_skip_unchanged_resync';

NOTIFY pgrst, 'reload schema';

COMMIT;
