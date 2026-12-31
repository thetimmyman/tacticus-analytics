BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path TO extensions, public, pg_catalog;

SELECT plan(3);

INSERT INTO public.guild_config (id, guild_code, display_name, created_at, enabled)
VALUES (931101, 'HOLD-ONE', 'Hold One', now(), true);

INSERT INTO public.sync_queue (guild_code, job_type, status, progress)
VALUES
  ('HOLD-ONE', 'full_sync', 'failed', '{"provider_hold_until":"2999-01-01T00:00:00.000Z"}'),
  ('HOLD-ONE', 'player_sync', 'completed', '{}');

SELECT ok(
  (SELECT pg_get_indexdef(indexrelid) LIKE '%(guild_code) WHERE%provider_hold_until%IS NOT NULL%'
     FROM pg_index
    WHERE indexrelid = to_regclass('public.idx_sync_queue_provider_hold')),
  'only rows that carry a hold are indexed');

CREATE FUNCTION pg_temp.plan_of(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE line text; result text := '';
BEGIN
  FOR line IN EXECUTE 'EXPLAIN (COSTS OFF) ' || p_sql LOOP
    result := result || line || E'\n';
  END LOOP;
  RETURN result;
END $$;

-- The fixture is too small for the planner to prefer an index on its own.
SET LOCAL enable_seqscan = off;

SELECT ok(
  strpos(pg_temp.plan_of($q$SELECT progress ->> 'provider_hold_until' FROM public.sync_queue
    WHERE guild_code = 'HOLD-ONE' AND progress ->> 'provider_hold_until' > '2026'
      AND status = ANY ('{pending,processing,failed}')$q$),
    'idx_sync_queue_provider_hold') > 0,
  'the hold check reads the partial index');

SELECT results_eq(
  $$SELECT progress ->> 'provider_hold_until' FROM public.sync_queue
    WHERE guild_code = 'HOLD-ONE' AND progress ->> 'provider_hold_until' > '2026'
      AND status = ANY ('{pending,processing,failed}')$$,
  $$VALUES ('2999-01-01T00:00:00.000Z'::text)$$,
  'a held job is still found');

SELECT * FROM finish();
ROLLBACK;
