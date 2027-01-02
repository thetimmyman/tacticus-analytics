-- Record who hosts an external replay, so Raidman recordings can be listed
-- next to YouTube videos without being given a made-up video id.
-- target-db: general
-- Rollback: supabase/rollback/20270102190000_external_replay_identity.rollback.sql
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'External replay identity requires postgres';
  END IF;
END
$guard$;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- Both tables hold a few thousand rows, so each scan and index build below takes
-- well under a second. One transaction keeps them reversible.
ALTER TABLE public.replay_ingest_queue
  ADD COLUMN external_key text,
  ADD COLUMN source_date_basis text,
  ADD COLUMN source_libraries text[],
  -- squawk-ignore constraint-missing-not-valid
  ADD CONSTRAINT replay_ingest_queue_external_key_check
    CHECK (external_key ~ '^(youtube:[A-Za-z0-9_-]{11}|raidman:[0-9a-f]{64})$'),
  -- squawk-ignore constraint-missing-not-valid
  ADD CONSTRAINT replay_ingest_queue_source_date_basis_check
    CHECK (source_date_basis IN ('battle', 'upload'));
ALTER TABLE public.boss_playbook_replays
  ADD COLUMN external_key text,
  ADD COLUMN source_date_basis text,
  ADD COLUMN source_libraries text[],
  -- squawk-ignore constraint-missing-not-valid
  ADD CONSTRAINT boss_playbook_replays_external_key_check
    CHECK (external_key ~ '^(youtube:[A-Za-z0-9_-]{11}|raidman:[0-9a-f]{64})$'),
  -- squawk-ignore constraint-missing-not-valid
  ADD CONSTRAINT boss_playbook_replays_source_date_basis_check
    CHECK (source_date_basis IN ('battle', 'upload')),
  DROP CONSTRAINT IF EXISTS boss_playbook_replays_video_type_check,
  -- squawk-ignore constraint-missing-not-valid
  ADD CONSTRAINT boss_playbook_replays_video_type_check
    CHECK (video_type IN ('youtube', 'uploaded', 'external'));

COMMENT ON COLUMN public.replay_ingest_queue.external_key IS
  'Host and id of the recording (youtube:<id> or raidman:<sha256>); one row per source_system';
COMMENT ON COLUMN public.replay_ingest_queue.source_date_basis IS
  'What posted_at means: the battle itself, or the upload of a video of it';
COMMENT ON COLUMN public.replay_ingest_queue.source_libraries IS
  'Libraries that list this recording';
COMMENT ON COLUMN public.boss_playbook_replays.external_key IS
  'Host and id of the recording (youtube:<id> or raidman:<sha256>)';
COMMENT ON COLUMN public.boss_playbook_replays.source_date_basis IS
  'What source_published_at means: the battle itself, or the upload of a video of it';
COMMENT ON COLUMN public.boss_playbook_replays.source_libraries IS
  'Libraries that list this recording';

-- Key the existing videos. Their last-changed times stay as they were.
ALTER TABLE public.replay_ingest_queue DISABLE TRIGGER USER;
ALTER TABLE public.boss_playbook_replays DISABLE TRIGGER USER;
UPDATE public.replay_ingest_queue
SET external_key = 'youtube:' || external_video_id, source_date_basis = 'upload'
WHERE source_system = 'terminus-maximus'
  AND external_video_id ~ '^[A-Za-z0-9_-]{11}$';
UPDATE public.boss_playbook_replays
SET external_key = 'youtube:' || substring(video_url FROM '[?&]v=([A-Za-z0-9_-]{11})$'),
    source_date_basis = 'upload'
WHERE source_system = 'terminus-maximus'
  AND video_type = 'youtube'
  AND video_url ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$';
ALTER TABLE public.replay_ingest_queue ENABLE TRIGGER USER;
ALTER TABLE public.boss_playbook_replays ENABLE TRIGGER USER;

-- Not partial: an upsert can only infer a full unique index. Rows without a
-- key (Discord, uploads) never collide, because NULLs are distinct.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX uq_replay_ingest_queue_external_key
  ON public.replay_ingest_queue (source_system, external_key);
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX uq_boss_playbook_replays_external_key
  ON public.boss_playbook_replays (source_system, external_key);

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20270102190000', 'external_replay_identity');
NOTIFY pgrst, 'reload schema';
COMMIT;
