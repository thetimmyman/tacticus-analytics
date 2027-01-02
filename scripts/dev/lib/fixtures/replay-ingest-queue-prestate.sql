-- public.replay_ingest_queue predates the clean baseline and no migration
-- creates it. Limited to the columns later migrations and suites touch.
CREATE TABLE IF NOT EXISTS public.replay_ingest_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_system text NOT NULL DEFAULT 'discord-forum',
  external_video_id text,
  review_status text NOT NULL DEFAULT 'needs_review',
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.replay_ingest_queue ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.replay_ingest_queue FROM anon, authenticated;
CREATE UNIQUE INDEX IF NOT EXISTS uq_replay_ingest_queue_external_video
  ON public.replay_ingest_queue (source_system, external_video_id);
CREATE OR REPLACE TRIGGER set_replay_ingest_queue_updated_at
  BEFORE UPDATE ON public.replay_ingest_queue
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
