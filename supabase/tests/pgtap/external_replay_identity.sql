-- One row per recording, whichever site hosts it.
BEGIN;
SET search_path TO extensions, public, pg_catalog;
SELECT plan(8);

SELECT lives_ok(
  $$INSERT INTO public.replay_ingest_queue (source_system, external_key)
    VALUES ('terminus-maximus', 'raidman:' || repeat('ab', 32))
    ON CONFLICT (source_system, external_key) DO NOTHING$$,
  'a Raidman recording is staged without a video id'
);
SELECT lives_ok(
  $$INSERT INTO public.replay_ingest_queue (source_system, external_key)
    VALUES ('terminus-maximus', 'raidman:' || repeat('ab', 32))
    ON CONFLICT (source_system, external_key) DO NOTHING$$,
  'staging it again is accepted'
);
SELECT is(
  (SELECT count(*)::integer FROM public.replay_ingest_queue WHERE external_key LIKE 'raidman:%'),
  1, 'and still leaves one row'
);
SELECT lives_ok(
  $$INSERT INTO public.replay_ingest_queue (source_system, external_video_id)
    VALUES ('terminus-maximus', 'oldrelease1')
    ON CONFLICT (source_system, external_video_id) DO NOTHING$$,
  'the previous application release can still stage videos'
);
SELECT throws_ok(
  $$UPDATE public.replay_ingest_queue SET external_key = 'raidman:../admin' WHERE external_key LIKE 'raidman:%'$$,
  '23514', NULL, 'a malformed key is refused'
);
SELECT lives_ok(
  $$INSERT INTO public.boss_playbook_replays (boss_id, title, video_type, video_url, source_system, external_key)
    VALUES ('magnus', 'linked', 'external', 'https://tacticus-raidman.com/public/replays/' || repeat('ab', 32),
            'terminus-maximus', 'raidman:' || repeat('ab', 32))$$,
  'a linked-only replay can be published'
);
SELECT throws_ok(
  $$INSERT INTO public.boss_playbook_replays (boss_id, title, video_type, source_system, external_key)
    VALUES ('magnus', 'again', 'external', 'terminus-maximus', 'raidman:' || repeat('ab', 32))$$,
  '23505', NULL, 'the same recording cannot be published twice'
);
SELECT throws_ok(
  $$UPDATE public.boss_playbook_replays SET video_type = 'iframe'$$,
  '23514', NULL, 'an unknown video type is refused'
);

SELECT * FROM finish();
ROLLBACK;
