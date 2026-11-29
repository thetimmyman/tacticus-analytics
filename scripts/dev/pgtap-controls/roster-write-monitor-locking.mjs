import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'

// Exercise roster-write monitor locking against a real disposable PostgreSQL 17
// instance (network disabled), verifying both the predecessor deadlock and the
// deadlock-free fix under a mid-pass guild disable with a competing clear.
const read = (relPath) =>
  readFileSync(new URL(`../../../${relPath}`, import.meta.url), 'utf8')

const alertPolicySql = read(
  'supabase/migrations/20261004230000_alert_persistence_policy.sql'
)
const healthVerdictSql = read(
  'supabase/migrations/20260927220000_roster_write_sync_health_verdict.sql'
)
const predecessorSql = read(
  'supabase/migrations/20261119150000_roster_write_stamp_unassessable_guild_keys.sql'
)
const fixedMigrationSql = read(
  'supabase/migrations/20261129023000_roster_write_consistent_alert_locking.sql'
)

const notifyMatch = alertPolicySql.match(
  /CREATE OR REPLACE FUNCTION monitoring\.notify\([\s\S]*?\$function\$;/u
)
assert(notifyMatch, 'monitoring.notify() definition must be present in source')
const monitoringNotifySql = notifyMatch[0]

const container = `roster-write-locking-${randomUUID()}`

function docker(args, input) {
  return spawnSync('docker', args, {
    input,
    encoding: 'utf8',
    timeout: 60_000
  })
}

function query(input) {
  return docker(
    [
      'exec',
      '-i',
      container,
      'psql',
      '-X',
      '-qAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'postgres'
    ],
    input
  )
}

function sql(input) {
  const result = query(input)
  assert.equal(result.status, 0, result.error?.message ?? result.stderr)
  return result.stdout.trim()
}

function startSession(applicationName) {
  const child = spawn(
    'docker',
    [
      'exec',
      '-i',
      container,
      'psql',
      '-X',
      '-qAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      `dbname=postgres application_name=${applicationName}`
    ],
    { stdio: ['pipe', 'pipe', 'pipe'] }
  )
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk) => {
    stdout += chunk.toString('utf8')
  })
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString('utf8')
  })
  const done = new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('close', (code) =>
      resolve({ code, stdout: stdout.trim(), stderr })
    )
  })
  return {
    send(statement) {
      child.stdin.write(`${statement}\n`)
    },
    end(statement) {
      if (statement) child.stdin.write(`${statement}\n`)
      child.stdin.end()
      return done
    },
    kill() {
      child.kill('SIGKILL')
    }
  }
}

async function waitFor(label, predicateSql, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (sql(predicateSql) === 't') return
    await setTimeout(100)
  }
  const locks = sql(`
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'app', a.application_name,
      'state', a.state,
      'wait_event', a.wait_event,
      'locktype', l.locktype,
      'classid', l.classid,
      'objid', l.objid,
      'granted', l.granted
    )), '[]'::jsonb)
    FROM pg_locks l
    JOIN pg_stat_activity a ON a.pid = l.pid
    WHERE a.application_name <> '';
  `)
  throw new Error(`Timed out waiting for ${label}; pg_locks=${locks}`)
}

function seedFixture() {
  sql(`
    TRUNCATE public.guild_config, public.player_mapping, public.sync_health, monitoring.alert_state;

    INSERT INTO public.guild_config (
      guild_code, display_name, enabled, last_successful_sync,
      api_key_encrypted, api_key_is_valid, auto_sync_enabled, consecutive_sync_failures
    ) VALUES
      ('AAA_UNASSESSABLE', 'Synthetic unassessable guild', true, now() - INTERVAL '5 minutes', NULL, NULL, true, 0),
      ('AAA_UNASSESSABLE_CLR', 'Synthetic cleared unassessable guild', true, now() - INTERVAL '5 minutes', NULL, NULL, true, 0),
      ('AAA_UNASSESSABLE_NEW', 'Synthetic keyless unassessable guild', true, now() - INTERVAL '5 minutes', NULL, NULL, true, 0),
      ('ZZZ_GATE', 'Synthetic barrier guild', true, now() - INTERVAL '5 minutes', NULL, NULL, true, 0);

    INSERT INTO public.player_mapping (guild_code, is_current, updated_at) VALUES
      ('AAA_UNASSESSABLE', true, now() - INTERVAL '10 days'),
      ('AAA_UNASSESSABLE_CLR', true, now() - INTERVAL '1 hour'),
      ('AAA_UNASSESSABLE_NEW', true, now() - INTERVAL '1 hour'),
      ('ZZZ_GATE', true, now() - INTERVAL '1 hour'),
      ('ZZZ_GATE', true, now() - INTERVAL '1 hour'),
      ('ZZZ_GATE', true, now() - INTERVAL '1 hour'),
      ('ZZZ_GATE', true, now() - INTERVAL '1 hour');

    INSERT INTO monitoring.alert_state (
      alert_key, status, since, last_seen_at, last_title, last_body,
      last_notified_at, renotify_count, consecutive_count, quiet_firing
    ) VALUES
      ('roster.write.AAA_UNASSESSABLE', 'firing', now() - INTERVAL '3 days', now() - INTERVAL '3 days',
       'Roster write stalled: AAA_UNASSESSABLE', 'prior firing body',
       now() - INTERVAL '1 day', 1, 2, true),
      ('roster.write.AAA_UNASSESSABLE_CLR', 'cleared', now() - INTERVAL '3 days', now() - INTERVAL '3 days',
       'Roster write stalled: AAA_UNASSESSABLE_CLR', 'old healthy roster',
       NULL, 0, 0, false),
      ('roster.write.ZZZ_GATE', 'cleared', now() - INTERVAL '1 day', now() - INTERVAL '1 day',
       'Roster write stalled: ZZZ_GATE', 'healthy',
       NULL, 0, 0, false);
  `)
}

async function runMidPassDisableRace({ expectDeadlock }) {
  seedFixture()
  const barrier = startSession('rw_barrier')
  const monitor = startSession('rw_monitor')
  const clearer = startSession('rw_clearer')

  try {
    // Hold the advisory lock on ZZZ_GATE so the monitor pauses after visiting
    // AAA_UNASSESSABLE in Pass 1 and before starting the Pass 2 retirement loop.
    barrier.send(`
      BEGIN;
      SELECT pg_advisory_xact_lock(hashtext('monitoring.notify'), hashtext('roster.write.ZZZ_GATE'));
    `)
    await waitFor(
      'barrier holds ZZZ_GATE advisory lock',
      `SELECT EXISTS (
         SELECT 1 FROM pg_locks l
         JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE a.application_name = 'rw_barrier'
          AND l.locktype = 'advisory'
          AND l.granted
       );`
    )

    const monitorDone = monitor.end(
      'SELECT public.check_guild_roster_write_health(7, 0.5, 3, true);'
    )
    await waitFor(
      'monitor pauses on ZZZ_GATE after Pass 1 stamped AAA_UNASSESSABLE',
      `SELECT EXISTS (
         SELECT 1 FROM pg_locks l
         JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE a.application_name = 'rw_monitor'
          AND l.locktype = 'advisory'
          AND NOT l.granted
       );`
    )

    // Disable the unassessable guild mid-pass before Pass 2 scans guild_config.
    sql(
      "UPDATE public.guild_config SET enabled = false WHERE guild_code = 'AAA_UNASSESSABLE';"
    )

    // Start a competing clear for the same alert key while the monitor is paused.
    const clearerDone = clearer.end(
      "SELECT monitoring.notify('roster.write.AAA_UNASSESSABLE', 'cleared', 'Competing clear', 'external clear', true);"
    )

    if (expectDeadlock) {
      // Predecessor bug: clearer grabs the advisory lock first, then blocks on
      // the alert_state row lock already held by the monitor.
      await waitFor(
        'competing clear holds advisory lock and blocks on monitor row lock',
        `SELECT EXISTS (
           SELECT 1 FROM pg_locks l
           JOIN pg_stat_activity a ON a.pid = l.pid
          WHERE a.application_name = 'rw_clearer'
            AND l.locktype = 'advisory'
            AND l.granted
         ) AND EXISTS (
           SELECT 1 FROM pg_locks l
           JOIN pg_stat_activity a ON a.pid = l.pid
          WHERE a.application_name = 'rw_clearer'
            AND l.locktype IN ('transactionid', 'tuple')
            AND NOT l.granted
         );`
      )
    } else {
      // Fixed locking: monitor already holds AAA_UNASSESSABLE's advisory lock,
      // so the competing clear waits on the advisory lock (same order, no cycle).
      await waitFor(
        'competing clear waits on AAA_UNASSESSABLE advisory lock',
        `SELECT EXISTS (
           SELECT 1 FROM pg_locks l
           JOIN pg_stat_activity a ON a.pid = l.pid
          WHERE a.application_name = 'rw_clearer'
            AND l.locktype = 'advisory'
            AND NOT l.granted
         );`
      )
    }

    await barrier.end('COMMIT;')
    const [monitorRes, clearerRes] = await Promise.all([
      monitorDone,
      clearerDone
    ])

    const combinedWarnings = `${monitorRes.stderr}\n${clearerRes.stderr}`
    if (expectDeadlock) {
      assert.match(
        combinedWarnings,
        /deadlock detected/u,
        `expected predecessor deadlock warning, got monitor=${JSON.stringify(monitorRes)} clearer=${JSON.stringify(clearerRes)}`
      )
      return
    }

    assert.equal(monitorRes.code, 0, monitorRes.stderr)
    assert.equal(clearerRes.code, 0, clearerRes.stderr)
    assert.equal(
      monitorRes.stdout,
      '0',
      `monitor should return 0 firing guilds, got ${monitorRes.stdout}`
    )
    assert.doesNotMatch(combinedWarnings, /deadlock detected/iu)
    assert.doesNotMatch(combinedWarnings, /WARNING:/u)

    const status = sql(
      "SELECT status FROM monitoring.alert_state WHERE alert_key = 'roster.write.AAA_UNASSESSABLE';"
    )
    assert.equal(status, 'cleared', 'clearance must be recorded')

    // Verify unassessable-guild invariants on the sibling keys touched in the same pass.
    const clearedBody = sql(
      "SELECT last_body FROM monitoring.alert_state WHERE alert_key = 'roster.write.AAA_UNASSESSABLE_CLR';"
    )
    assert.match(clearedBody, /not assessable/u)
    const createdMissing = sql(
      "SELECT count(*) FROM monitoring.alert_state WHERE alert_key = 'roster.write.AAA_UNASSESSABLE_NEW';"
    )
    assert.equal(
      createdMissing,
      '0',
      'unassessable guild without an existing key must not create a row'
    )
  } finally {
    barrier.kill()
    monitor.kill()
    clearer.kill()
  }
}

async function runRetirementDeleteRace() {
  sql(`
    TRUNCATE public.guild_config, public.player_mapping, public.sync_health, monitoring.alert_state;

    INSERT INTO public.guild_config (
      guild_code, display_name, enabled, last_successful_sync,
      api_key_encrypted, api_key_is_valid, auto_sync_enabled, consecutive_sync_failures
    ) VALUES
      ('AAA_AGED', 'Synthetic aged disabled guild', false, now() - INTERVAL '3 days', NULL, NULL, true, 0);

    INSERT INTO monitoring.alert_state (
      alert_key, status, since, last_seen_at, last_title, last_body,
      last_notified_at, renotify_count, consecutive_count, quiet_firing
    ) VALUES
      ('roster.write.AAA_AGED', 'cleared', now() - INTERVAL '2 hours', now() - INTERVAL '2 hours',
       'Roster write stalled: AAA_AGED', 'old cleared body',
       NULL, 0, 0, false);
  `)

  const competing = startSession('rw_retire_competing')
  const monitor = startSession('rw_retire_monitor')

  try {
    // Hold AAA_AGED's advisory lock and re-fire it before committing; the
    // monitor must wait on the advisory lock, observe the new firing state
    // under FOR UPDATE, and clear it instead of deleting the row.
    competing.send(`
      BEGIN;
      SELECT monitoring.notify('roster.write.AAA_AGED', 'firing', 'Refired', 'still firing', true);
    `)
    await waitFor(
      'competing notify holds AAA_AGED advisory lock',
      `SELECT EXISTS (
         SELECT 1 FROM pg_locks l
         JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE a.application_name = 'rw_retire_competing'
          AND l.locktype = 'advisory'
          AND l.granted
       );`
    )

    const monitorDone = monitor.end(
      'SELECT public.check_guild_roster_write_health(7, 0.5, 3, true);'
    )
    await waitFor(
      'retirement pass waits on AAA_AGED advisory lock',
      `SELECT EXISTS (
         SELECT 1 FROM pg_locks l
         JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE a.application_name = 'rw_retire_monitor'
          AND l.locktype = 'advisory'
          AND NOT l.granted
       );`
    )

    const competingRes = await competing.end('COMMIT;')
    const monitorRes = await monitorDone
    assert.equal(competingRes.code, 0, competingRes.stderr)
    assert.equal(monitorRes.code, 0, monitorRes.stderr)
    assert.doesNotMatch(
      `${competingRes.stderr}\n${monitorRes.stderr}`,
      /deadlock detected|WARNING:/iu
    )

    const row = sql(
      "SELECT status || '|' || (since > now() - INTERVAL '1 minute')::text FROM monitoring.alert_state WHERE alert_key = 'roster.write.AAA_AGED';"
    )
    assert.equal(
      row,
      'cleared|true',
      'retirement must observe committed firing state and clear rather than delete'
    )
  } finally {
    competing.kill()
    monitor.kill()
  }
}

try {
  const start = docker([
    'run',
    '-d',
    '--network',
    'none',
    '--name',
    container,
    '-e',
    'POSTGRES_PASSWORD=throwaway',
    'postgres:17',
    '-c',
    'deadlock_timeout=100ms'
  ])
  assert.equal(start.status, 0, start.error?.message ?? start.stderr)

  let ready = false
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (
      docker([
        'exec',
        container,
        'pg_isready',
        '-h',
        '127.0.0.1',
        '-U',
        'postgres'
      ]).status === 0
    ) {
      ready = true
      break
    }
    await setTimeout(1000)
  }
  assert.ok(ready, 'disposable PostgreSQL 17 must become ready')

  sql(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA supabase_migrations;
    CREATE TABLE supabase_migrations.schema_migrations (
      version text PRIMARY KEY,
      name text NOT NULL
    );
    CREATE SCHEMA monitoring;
    CREATE TABLE monitoring.alert_state (
      alert_key text PRIMARY KEY,
      status text NOT NULL,
      since timestamptz NOT NULL DEFAULT now(),
      last_seen_at timestamptz NOT NULL DEFAULT now(),
      last_title text,
      last_body text,
      last_notified_at timestamptz,
      renotify_count integer NOT NULL DEFAULT 0,
      consecutive_count integer NOT NULL DEFAULT 0,
      quiet_firing boolean NOT NULL DEFAULT false
    );
    CREATE FUNCTION monitoring.is_tracked(p_alert_key text) RETURNS boolean
      LANGUAGE sql STABLE AS $$ SELECT false $$;
    CREATE FUNCTION monitoring.webhook_for(p_alert_key text) RETURNS text
      LANGUAGE sql STABLE AS $$ SELECT NULL::text $$;
    CREATE FUNCTION monitoring.alert_policy_for(p_alert_key text)
      RETURNS TABLE(min_consecutive integer, min_firing_duration interval)
      LANGUAGE sql STABLE AS $$ SELECT 1, NULL::interval $$;

    CREATE TABLE public.guild_config (
      guild_code text PRIMARY KEY,
      display_name text,
      enabled boolean,
      last_successful_sync timestamptz,
      api_key_encrypted text,
      api_key_is_valid boolean,
      auto_sync_enabled boolean,
      consecutive_sync_failures integer
    );
    CREATE TABLE public.player_mapping (
      id serial PRIMARY KEY,
      guild_code text NOT NULL,
      is_current boolean NOT NULL DEFAULT true,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE public.sync_health (
      guild_code text PRIMARY KEY,
      last_roster_write_at timestamptz,
      roster_write_failures integer NOT NULL DEFAULT 0
    );
  `)
  sql(monitoringNotifySql)
  sql(healthVerdictSql)

  // 1. Negative control: predecessor deadlocks under the mid-pass disable race.
  sql(predecessorSql)
  await runMidPassDisableRace({ expectDeadlock: true })

  // 2. Positive control: fixed migration uses consistent locking and completes both calls.
  sql(fixedMigrationSql)
  await runMidPassDisableRace({ expectDeadlock: false })

  // 3. Positive control: retirement loop serializes with competing notifications.
  await runRetirementDeleteRace()

  console.log(
    'roster-write-monitor-locking control passed (predecessor deadlock reproduced; fixed mid-pass disable and retirement races deadlock-free).'
  )
} finally {
  spawnSync('docker', ['rm', '-f', container], { stdio: 'ignore' })
}
