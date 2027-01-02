-- target-db: general
-- Older application versions run on the newer schema, so roll the application
-- back first and use this only if the schema itself is the problem. It refuses
-- to run while linked-only replays exist, because dropping them is a decision
-- about people's library, not a schema step.
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'External replay identity requires postgres';
  END IF;
  IF EXISTS (SELECT FROM public.boss_playbook_replays WHERE video_type = 'external') THEN
    RAISE EXCEPTION 'External replays are still published; remove them first';
  END IF;
  -- Their key is all that identifies them; without it a rejected replay would
  -- be imported and published again.
  IF EXISTS (SELECT FROM public.replay_ingest_queue WHERE external_key IS NOT NULL AND external_video_id IS NULL) THEN
    RAISE EXCEPTION 'Review decisions on external replays would be lost; export and remove them first';
  END IF;
END
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE public.boss_playbook_replays
  DROP COLUMN external_key,
  DROP COLUMN source_date_basis,
  DROP COLUMN source_libraries,
  DROP CONSTRAINT boss_playbook_replays_video_type_check,
  ADD CONSTRAINT boss_playbook_replays_video_type_check
    CHECK (video_type IN ('youtube', 'uploaded'));
ALTER TABLE public.replay_ingest_queue
  DROP COLUMN external_key,
  DROP COLUMN source_date_basis,
  DROP COLUMN source_libraries;
DELETE FROM supabase_migrations.schema_migrations
WHERE version = '20270102190000' AND name = 'external_replay_identity';
NOTIFY pgrst, 'reload schema';
COMMIT;
