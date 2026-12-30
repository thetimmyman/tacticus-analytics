-- Safe while the app is running: without the function it evaluates every member.
BEGIN;
DROP FUNCTION IF EXISTS public.get_achievement_inputs(integer[]);
DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261230080000';

NOTIFY pgrst, 'reload schema';
COMMIT;
