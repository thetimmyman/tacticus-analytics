-- target-db: general
-- Acquire the per-key monitoring.notify advisory lock before locking monitoring.alert_state
-- rows during roster-write liveness stamping and retirement so overlapping clearances follow
-- the same lock order and cannot deadlock.
-- Rollback: re-apply 20261119150000_roster_write_stamp_unassessable_guild_keys.sql (no rows change).

BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION
      'This migration targets the General database only; refusing to run on %',
      current_database();
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.check_guild_roster_write_health(
  p_stale_days integer DEFAULT 7,
  p_min_fresh_fraction numeric DEFAULT 0.5,
  p_min_current_rows integer DEFAULT 3,
  p_quiet boolean DEFAULT false
) RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO pg_catalog, public
  AS $$
DECLARE
  r                record;
  firing           integer := 0;
  v_alert_key      text;
  body             text;
  retired          record;
  v_retired_status text;
  v_retired_since  timestamptz;
BEGIN
  FOR r IN
    SELECT * FROM public.guild_roster_write_health(
      p_stale_days, p_min_fresh_fraction, p_min_current_rows)
     ORDER BY guild_code
  LOOP
    v_alert_key := 'roster.write.' || r.guild_code;

    IF r.verdict IN ('failing', 'stale') THEN
      firing := firing + 1;
      body := format(
        'Guild %s roster write looks DEAD (%s).'
        || E'\n  is_current rows: %s, written in the last %s day(s): %s (fraction %s, floor %s)'
        || E'\n  recorded consecutive roster-write failures: %s'
        || E'\n  last recorded roster write: %s (%s h ago)'
        || E'\n  max(player_mapping.updated_at): %s  <-- deliberately NOT the measure;'
        || E'\n      claim-corridor writes keep this current while the roster stands still'
        || E'\n  sync reporting healthy at the same time: %s',
        r.guild_code, r.verdict,
        r.current_rows,
        GREATEST(COALESCE(p_stale_days, 7), 1),
        r.rows_written_in_window,
        COALESCE(r.fresh_fraction::text, 'n/a'),
        COALESCE(p_min_fresh_fraction, 0.5),
        r.roster_write_failures,
        COALESCE(r.last_roster_write_at::text, 'never recorded'),
        COALESCE(r.roster_write_age_hours::text, 'n/a'),
        COALESCE(r.max_updated_at::text, 'none'),
        r.sync_looks_healthy);

      PERFORM monitoring.notify(
        v_alert_key, 'firing',
        format('Roster write stalled: %s', r.guild_code),
        body, p_quiet);

    ELSIF r.verdict = 'sync_dead' THEN
      PERFORM monitoring.notify(
        v_alert_key, 'cleared',
        format('Roster write stalled: %s', r.guild_code),
        format('Roster alert withdrawn for %s: every sync lane skips this guild and no '
               || 'clean sync landed in the last %s day(s), so the stale roster is a sync '
               || 'outage, not a roster-write stall.',
               r.guild_code, GREATEST(COALESCE(p_stale_days, 7), 1)),
        p_quiet);

    ELSIF r.verdict = 'ok' THEN
      PERFORM monitoring.notify(
        v_alert_key, 'cleared',
        format('Roster write stalled: %s', r.guild_code),
        format('Roster write is landing again for %s: %s of %s is_current rows '
               || 'stamped in the last %s day(s) (fraction %s).',
               r.guild_code, r.rows_written_in_window, r.current_rows,
               GREATEST(COALESCE(p_stale_days, 7), 1),
               COALESCE(r.fresh_fraction::text, 'n/a')),
        p_quiet);

    ELSE
      -- Unassessable verdicts ('too_few_rows', 'never_synced'): refresh liveness on an existing
      -- key without notifying or creating a row. Take the monitoring.notify per-key advisory lock
      -- before locking monitoring.alert_state so concurrent clearances share one lock order.
      PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('monitoring.notify'),
        pg_catalog.hashtext(v_alert_key));

      UPDATE monitoring.alert_state AS s
         SET last_seen_at = now(),
             last_body = CASE
               WHEN s.status = 'cleared' THEN
                 CASE r.verdict
                   WHEN 'never_synced' THEN format(
                     'Guild %s has no successful sync recorded; roster-write health is not '
                     || 'assessable until it syncs.', r.guild_code)
                   ELSE format(
                     'Guild %s has %s is_current row(s), below the floor of %s; roster-write '
                     || 'health is not assessable until the roster grows back.',
                     r.guild_code, r.current_rows,
                     GREATEST(COALESCE(p_min_current_rows, 3), 1))
                 END
               ELSE s.last_body
             END
       WHERE s.alert_key = v_alert_key;
    END IF;
  END LOOP;

  -- Retire keys of guilds no longer enabled. Firing keys post a cleared notice on one run and
  -- cleared rows are deleted only once at least an hour old, after locking in the same order
  -- as monitoring.notify() (per-key advisory lock, then monitoring.alert_state row lock).
  FOR retired IN
    SELECT s.alert_key
      FROM monitoring.alert_state s
     WHERE s.alert_key LIKE 'roster.write.%'
       AND NOT EXISTS (
         SELECT 1
           FROM public.guild_config gc
          WHERE gc.enabled IS TRUE
            AND 'roster.write.' || gc.guild_code = s.alert_key)
     ORDER BY s.alert_key
  LOOP
    -- Quick check before locking: a guild re-enabled since the scan keeps its key.
    CONTINUE WHEN EXISTS (
      SELECT 1
        FROM public.guild_config gc
       WHERE gc.enabled IS TRUE
         AND 'roster.write.' || gc.guild_code = retired.alert_key);

    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext('monitoring.notify'),
      pg_catalog.hashtext(retired.alert_key));

    -- Re-check after locking in case the guild was re-enabled while waiting.
    CONTINUE WHEN EXISTS (
      SELECT 1
        FROM public.guild_config gc
       WHERE gc.enabled IS TRUE
         AND 'roster.write.' || gc.guild_code = retired.alert_key);

    SELECT s.status, s.since
      INTO v_retired_status, v_retired_since
      FROM monitoring.alert_state AS s
     WHERE s.alert_key = retired.alert_key
       FOR UPDATE;
    CONTINUE WHEN NOT FOUND;

    IF v_retired_status = 'firing' THEN
      PERFORM monitoring.notify(
        retired.alert_key, 'cleared',
        format('Roster write stalled: %s', substr(retired.alert_key, 14)),
        format('Roster alert withdrawn for %s: guild disabled, monitoring retired.',
               substr(retired.alert_key, 14)),
        p_quiet);
    ELSIF v_retired_since <= now() - INTERVAL '1 hour' THEN
      DELETE FROM monitoring.alert_state AS s
       WHERE s.alert_key = retired.alert_key AND s.status = 'cleared';
    END IF;
  END LOOP;

  RETURN firing;
EXCEPTION WHEN OTHERS THEN
  -- Never let the monitor kill its own cron slot.
  RAISE WARNING '[check_guild_roster_write_health] monitor error: %', SQLERRM;
  RETURN -1;
END;
$$;

ALTER FUNCTION public.check_guild_roster_write_health(integer, numeric, integer, boolean)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION public.check_guild_roster_write_health(integer, numeric, integer, boolean)
  FROM PUBLIC, anon, authenticated;

DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     CROSS JOIN unnest(ARRAY['anon', 'authenticated']) AS role_name
     WHERE n.nspname = 'public'
       AND p.proname = 'check_guild_roster_write_health'
       AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name)
       AND has_function_privilege(role_name, p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'anon or authenticated can execute check_guild_roster_write_health';
  END IF;
END;
$verify$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261129023000', 'roster_write_consistent_alert_locking')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
