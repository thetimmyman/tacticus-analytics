import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'

// Rehearse forward seeding and guarded recovery for hero_mappings in a real
// disposable PostgreSQL 17 instance (network disabled), verifying that
// pre-existing and post-migration player_roster rows and mapping IDs survive.
const read = (relPath) =>
  readFileSync(new URL(`../../../${relPath}`, import.meta.url), 'utf8')

const forwardMigrationSql = read(
  'supabase/migrations/20261125180000_seed_missing_hero_mappings.sql'
)
const guardedRollbackSql = read(
  'supabase/snippets/20261125180000_rollback_seed_missing_hero_mappings.sql'
)

// Guard against re-introducing an unconditional DELETE in the migration comment.
assert.doesNotMatch(
  forwardMigrationSql,
  /DELETE\s+FROM\s+public\.hero_mappings/iu,
  'forward migration must not document an unconditional DELETE rollback'
)

const container = `hero-catalog-rollback-${randomUUID()}`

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

function resetFixture({ astarInitialGameId = null } = {}) {
  const astarLiteral =
    astarInitialGameId === null ? 'NULL' : `'${astarInitialGameId}'`
  sql(`
    DROP TABLE IF EXISTS public.unexpected_fk_probe;
    TRUNCATE public.player_roster, public.hero_mappings RESTART IDENTITY CASCADE;

    -- One pre-existing mapping with a stable id and dependent roster row, one
    -- pre-existing unreferenced mapping, and astarEradicator with configurable game_id.
    INSERT INTO public.hero_mappings (id, unit_id, display_name, category, game_id)
    VALUES
      (7,  'astarEradicator',  'Synthetic Unit A', 'Hero', ${astarLiteral}),
      (42, 'orksWeirdboy',     'Synthetic Unit B', 'Hero', 'synth-unit-b'),
      (43, 'custoDreadnought', 'Synthetic Unit C', 'MOW',  'synth-unit-c');

    SELECT setval('public.hero_mappings_id_seq', 100, true);

    INSERT INTO public.player_roster (id, user_id, hero_mapping_id, rank_name, stars)
    VALUES
      (1001, '00000000-0000-4000-8000-000000000001'::uuid, 42, 'Gold I', 5);
  `)
}

function snapshotState() {
  return JSON.parse(
    sql(`
      SELECT jsonb_build_object(
        'mappings', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', id,
            'unit_id', unit_id,
            'display_name', display_name,
            'game_id', game_id
          ) ORDER BY unit_id)
          FROM public.hero_mappings
        ), '[]'::jsonb),
        'roster', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', id,
            'hero_mapping_id', hero_mapping_id,
            'rank_name', rank_name
          ) ORDER BY id)
          FROM public.player_roster
        ), '[]'::jsonb)
      );
    `)
  )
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
    'postgres:17'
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

  // Create the real hero_mappings and player_roster shape including ON DELETE CASCADE.
  sql(`
    CREATE TABLE public.hero_mappings (
      id serial PRIMARY KEY,
      unit_id text NOT NULL UNIQUE,
      display_name text,
      category text CHECK (category = ANY (ARRAY['Hero'::text, 'MOW'::text])),
      created_at timestamp without time zone DEFAULT now(),
      updated_at timestamp without time zone DEFAULT now(),
      game_id text,
      movement integer DEFAULT 3,
      traits text[] DEFAULT '{}'::text[],
      damage_profiles text[] DEFAULT '{}'::text[],
      item_slots text[] DEFAULT '{}'::text[],
      base_health integer,
      base_damage integer,
      base_armor integer
    );
    CREATE UNIQUE INDEX hero_mappings_game_id_key
      ON public.hero_mappings (game_id)
      WHERE game_id IS NOT NULL;

    CREATE TABLE public.player_roster (
      id bigint PRIMARY KEY,
      user_id uuid NOT NULL,
      hero_mapping_id integer NOT NULL,
      rank_name text NOT NULL,
      stars integer DEFAULT 0,
      CONSTRAINT player_roster_hero_mapping_id_fkey
        FOREIGN KEY (hero_mapping_id)
        REFERENCES public.hero_mappings(id)
        ON DELETE CASCADE
    );
  `)

  // 1. Seed pre-migration state, apply forward migration twice (idempotency),
  //    and insert a second roster row referencing a newly seeded mapping.
  resetFixture({ astarInitialGameId: null })
  sql(forwardMigrationSql)
  sql(forwardMigrationSql)

  const afterForward = snapshotState()
  const weirdboy = afterForward.mappings.find(
    (m) => m.unit_id === 'orksWeirdboy'
  )
  const dread = afterForward.mappings.find(
    (m) => m.unit_id === 'custoDreadnought'
  )
  const bile = afterForward.mappings.find((m) => m.unit_id === 'lostaBile')
  const fearmonger = afterForward.mappings.find(
    (m) => m.unit_id === 'lostaFearmonger'
  )
  const astar = afterForward.mappings.find(
    (m) => m.unit_id === 'astarEradicator'
  )

  assert.equal(weirdboy?.id, 42, 'pre-existing mapping ID must survive forward')
  assert.equal(
    weirdboy?.display_name,
    'Synthetic Unit B',
    'pre-existing mapping fields must survive ON CONFLICT DO NOTHING'
  )
  assert.equal(
    dread?.id,
    43,
    'pre-existing unreferenced mapping ID must survive'
  )
  assert.ok(bile && bile.id > 100, 'lostaBile must be newly inserted')
  assert.ok(
    fearmonger && fearmonger.id > 100,
    'lostaFearmonger must be newly inserted'
  )
  assert.equal(astar?.game_id, 'nubari', 'astarEradicator.game_id backfilled')

  // Write a post-migration roster row referencing newly seeded lostaBile.
  sql(`
    INSERT INTO public.player_roster (id, user_id, hero_mapping_id, rank_name, stars)
    VALUES (1002, '00000000-0000-4000-8000-000000000002'::uuid, ${bile.id}, 'Diamond I', 9);
  `)

  const beforeRecovery = snapshotState()
  assert.equal(beforeRecovery.roster.length, 2)

  // 2. Negative control: demonstrate why unconditional DELETE is destructive
  //    (inside a rolled-back transaction so fixture stays intact).
  const cascadeRemaining = sql(`
    BEGIN;
    DELETE FROM public.hero_mappings
     WHERE unit_id IN ('orksWeirdboy', 'lostaBile', 'lostaFearmonger', 'custoDreadnought');
    SELECT count(*) FROM public.player_roster;
    ROLLBACK;
  `)
  assert.equal(
    cascadeRemaining,
    '0',
    'negative control: unconditional DELETE cascades both roster rows'
  )

  // 3. Guarded recovery fails closed when operator provenance GUCs are unset.
  const unsetRes = query(guardedRollbackSql)
  assert.notEqual(unsetRes.status, 0, 'rollback must fail closed without GUCs')
  assert.match(unsetRes.stderr, /app\.hero_catalog_rollback_inserted_unit_ids/u)
  assert.deepEqual(snapshotState(), beforeRecovery)

  // 4. Guarded recovery rejects any unit_id outside the migration's 4 seeded targets.
  const badUnitRes = query(`
    SET app.hero_catalog_rollback_inserted_unit_ids = 'astarEradicator';
    SET app.hero_catalog_rollback_revert_astar_game_id = 'false';
    ${guardedRollbackSql}
  `)
  assert.notEqual(badUnitRes.status, 0, 'rollback must reject non-seeded unit')
  assert.match(badUnitRes.stderr, /unknown unit_id/iu)
  assert.deepEqual(snapshotState(), beforeRecovery)

  // 5. Guarded recovery refuses when an unexpected foreign key references hero_mappings.
  sql(`
    CREATE TABLE public.unexpected_fk_probe (
      id serial PRIMARY KEY,
      hero_id integer REFERENCES public.hero_mappings(id) ON DELETE CASCADE
    );
  `)
  const extraFkRes = query(`
    SET app.hero_catalog_rollback_inserted_unit_ids = 'lostaFearmonger';
    SET app.hero_catalog_rollback_revert_astar_game_id = 'false';
    ${guardedRollbackSql}
  `)
  assert.notEqual(
    extraFkRes.status,
    0,
    'rollback must refuse when unexpected referencing FKs exist'
  )
  assert.match(extraFkRes.stderr, /unexpected foreign key/iu)
  sql('DROP TABLE public.unexpected_fk_probe;')
  assert.deepEqual(snapshotState(), beforeRecovery)

  // 6. Rehearse guarded recovery with backup-confirmed inserted units
  //    ('lostaBile,lostaFearmonger') and revert astarEradicator.game_id = 'true'.
  const recoveryRes = query(`
    SET app.hero_catalog_rollback_inserted_unit_ids = 'lostaBile,lostaFearmonger';
    SET app.hero_catalog_rollback_revert_astar_game_id = 'true';
    ${guardedRollbackSql}
    RESET app.hero_catalog_rollback_inserted_unit_ids;
    RESET app.hero_catalog_rollback_revert_astar_game_id;
  `)
  assert.equal(recoveryRes.status, 0, recoveryRes.stderr)
  assert.match(
    recoveryRes.stderr,
    new RegExp(`preserved_referenced=\\[lostaBile#${bile.id}\\]`, 'u')
  )
  assert.match(
    recoveryRes.stderr,
    new RegExp(
      `deleted_unreferenced=\\[lostaFearmonger#${fearmonger.id}\\]`,
      'u'
    )
  )

  const afterRecovery = snapshotState()
  // Both roster rows and both referenced mapping IDs survive intact!
  assert.deepEqual(afterRecovery.roster, [
    { id: 1001, hero_mapping_id: 42, rank_name: 'Gold I' },
    { id: 1002, hero_mapping_id: bile.id, rank_name: 'Diamond I' }
  ])
  assert.deepEqual(
    afterRecovery.mappings.map((m) => [m.unit_id, m.id, m.game_id]),
    [
      ['astarEradicator', 7, null],
      ['custoDreadnought', 43, 'synth-unit-c'],
      ['lostaBile', bile.id, 'fabius-bile'],
      ['orksWeirdboy', 42, 'synth-unit-b']
    ]
  )

  // 7. Defense-in-depth rehearsal: even if all 4 seeded unit_ids are passed,
  //    both referenced mappings and both roster rows still survive with stable IDs,
  //    and revert_astar = 'false' preserves pre-existing astarEradicator.game_id.
  resetFixture({ astarInitialGameId: 'nubari' })
  sql(forwardMigrationSql)
  const bileId2 = Number(
    sql("SELECT id FROM public.hero_mappings WHERE unit_id = 'lostaBile';")
  )
  sql(`
    INSERT INTO public.player_roster (id, user_id, hero_mapping_id, rank_name, stars)
    VALUES (1002, '00000000-0000-4000-8000-000000000002'::uuid, ${bileId2}, 'Diamond I', 9);
  `)
  const defenseRes = query(`
    SET app.hero_catalog_rollback_inserted_unit_ids = 'orksWeirdboy,lostaBile,lostaFearmonger,custoDreadnought';
    SET app.hero_catalog_rollback_revert_astar_game_id = 'false';
    ${guardedRollbackSql}
    RESET app.hero_catalog_rollback_inserted_unit_ids;
    RESET app.hero_catalog_rollback_revert_astar_game_id;
  `)
  assert.equal(defenseRes.status, 0, defenseRes.stderr)
  const afterDefense = snapshotState()
  assert.deepEqual(afterDefense.roster, [
    { id: 1001, hero_mapping_id: 42, rank_name: 'Gold I' },
    { id: 1002, hero_mapping_id: bileId2, rank_name: 'Diamond I' }
  ])
  assert.deepEqual(
    afterDefense.mappings.map((m) => [m.unit_id, m.id, m.game_id]),
    [
      ['astarEradicator', 7, 'nubari'],
      ['lostaBile', bileId2, 'fabius-bile'],
      ['orksWeirdboy', 42, 'synth-unit-b']
    ]
  )

  console.log(
    'hero-catalog-rollback rehearsal passed (unconditional cascade reproduced; guarded recovery preserved both pre-existing and post-migration roster rows and stable mapping IDs).'
  )
} finally {
  spawnSync('docker', ['rm', '-f', container], { stdio: 'ignore' })
}
