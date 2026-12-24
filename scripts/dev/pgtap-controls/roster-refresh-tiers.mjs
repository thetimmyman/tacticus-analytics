import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) =>
  readFileSync(new URL(`../../../supabase/${path}`, import.meta.url), 'utf8')
const migration = read(
  'migrations/20261223210000_roster_refresh_by_sync_tier.sql'
)
const rollback = read(
  'rollback/20261223210000_roster_refresh_by_sync_tier.rollback.sql'
)
// The tier job exactly as existing databases have it, to compare against.
const tierJob =
  /CREATE FUNCTION public\.recalculate_sync_tiers\(\)[\s\S]*?\n\$\$;/.exec(
    read('migrations/20260813000000_clean_baseline.sql')
  )?.[0]

const UNIFORM = '1200,300,true'
const TIERED = `${UNIFORM},14400,43200`
const AGES = ['10 minutes', '1 hour', '5 hours', '13 hours']
const IDS = [101, 102, 103, 104, 105, 106, 108, 110, 111]

/** Runs on the disposable database of roster-snapshots.mjs, after its checks. */
export async function rosterRefreshTiers({ sql, service, concurrentService }) {
  assert(tierJob, 'the baseline must still contain the tier job')
  sql(`ALTER TABLE public.guild_config
      ADD COLUMN sync_tier text NOT NULL DEFAULT 'active',
      ADD COLUMN realtime_sync boolean NOT NULL DEFAULT false,
      ADD COLUMN updated_at timestamptz;
    ALTER TABLE public.player_mapping ADD COLUMN last_active_at timestamptz;
    ${tierJob}
    REVOKE ALL ON FUNCTION public.recalculate_sync_tiers() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.recalculate_sync_tiers() TO authenticated,service_role;
    INSERT INTO public.guild_config(guild_code,enabled,auto_sync_enabled,sync_tier,realtime_sync) VALUES
      ('T-ACTIVE',true,true,'active',false),('T-WARM',true,true,'warm',false),
      ('T-DORMANT',true,true,'dormant',false),('T-OUTDATED',true,true,'dormant',false),
      ('T-REALTIME',true,true,'dormant',true),('T-DISABLED',false,true,'active',false),
      ('T-LEFT',true,true,'dormant',false),('T-NEVER-DEMOTED',true,true,'active',false),
      ('T-UNSEEN',true,true,'active',false);
    INSERT INTO public.player_mapping(id,player_id,guild_code,is_current,last_active_at) VALUES
      (101,'tier-101','T-ACTIVE',true,now()-interval '1 day'),
      (102,'tier-102','T-WARM',true,now()-interval '10 days'),
      (103,'tier-103','T-DORMANT',true,now()-interval '60 days'),
      (104,'tier-104','T-OUTDATED',true,NULL),
      (105,'tier-105','T-REALTIME',true,now()-interval '60 days'),
      (106,'tier-106','T-DISABLED',true,now()),
      (107,'tier-107','T-OUTDATED',true,now()-interval '1 day'),
      (108,'tier-108','T-LEFT',true,NULL),
      (109,'tier-109','T-LEFT',false,now()-interval '60 days'),
      (110,'tier-110','T-NEVER-DEMOTED',true,now()-interval '60 days'),
      (111,'tier-111','T-UNSEEN',true,NULL);
    INSERT INTO public.player_roster_sync_state(player_mapping_id,attempt_id,attempted_at,verified_at,snapshot_hash)
      SELECT id,gen_random_uuid(),now(),now(),repeat('a',64) FROM unnest(ARRAY[${IDS}]) id;`)

  const checked = (age, ids = IDS) =>
    sql(`UPDATE public.player_roster_sync_state
      SET attempted_at=now()-interval '${age}',verified_at=now()-interval '${age}'
      WHERE player_mapping_id=ANY(ARRAY[${ids}])`)
  const due = (waits, role = 'service_role') =>
    JSON.parse(
      sql(
        `SET ROLE ${role}; SELECT coalesce(json_agg(id),'[]') FROM public.get_player_roster_refresh_candidates(ARRAY[${IDS}],${waits}) id`
      )
    )
  const claimSql = (id, waits) =>
    `SELECT public.try_begin_player_roster_refresh(${id},NULL,${waits})`
  const claim = (id, waits = TIERED) => JSON.parse(service(claimSql(id, waits)))
  const dueByAge = (waits) =>
    AGES.map((age) => {
      checked(age)
      return due(waits)
    })
  const tierJobResult = () =>
    JSON.parse(
      sql(`BEGIN; UPDATE public.guild_config SET sync_tier='active';
        SELECT json_agg(r ORDER BY r.guild_code) FROM public.recalculate_sync_tiers() r
          WHERE r.guild_code LIKE 'T-%';
        ROLLBACK;`)
    )

  const uniformBefore = dueByAge(UNIFORM)
  const tiersBefore = tierJobResult()
  assert.deepEqual(
    tiersBefore.map((row) => `${row.guild_code} ${row.new_tier}`),
    [
      'T-DORMANT dormant',
      'T-LEFT dormant',
      'T-NEVER-DEMOTED dormant',
      'T-REALTIME dormant',
      'T-UNSEEN dormant',
      'T-WARM warm'
    ]
  )
  sql(migration)
  assert.deepEqual(
    dueByAge(UNIFORM),
    uniformBefore,
    'callers that name no quiet waits get the answers they got before'
  )
  assert.deepEqual(
    tierJobResult(),
    tiersBefore,
    'the tier job classifies every guild as it did before'
  )

  const tiered = dueByAge(TIERED)
  assert.deepEqual(
    tiered,
    [
      [],
      [101, 104, 105, 108, 111],
      [101, 102, 104, 105, 108, 111],
      [101, 102, 103, 104, 105, 108, 110, 111]
    ],
    'only guilds whose current members have a known, old last visit wait longer'
  )
  for (const tier of ['active', 'warm', 'dormant']) {
    sql(
      `UPDATE public.guild_config SET sync_tier='${tier}' WHERE guild_code LIKE 'T-%'`
    )
    assert.deepEqual(
      dueByAge(TIERED),
      tiered,
      `the stored tier decides nothing, even with every guild ${tier}`
    )
  }
  tiered.forEach((ids, index) =>
    assert(
      ids.every((id) => uniformBefore[index].includes(id)),
      'tiers never make a member due sooner'
    )
  )
  checked('1 hour')
  checked('13 hours', [103])
  assert.deepEqual(
    due(TIERED),
    [103, 101, 104, 105, 108, 111],
    'the oldest check goes first, whatever the tier'
  )

  checked('1 hour')
  assert.equal(claim(103), null, 'a quiet member cannot be claimed early')
  assert.equal(
    claim(111).playerMappingId,
    111,
    'a guild without any recorded visit is claimed at the normal pace'
  )
  assert.equal(
    claim(102, UNIFORM).playerMappingId,
    102,
    'a caller that names no quiet waits still claims a quiet member'
  )
  assert.equal(
    JSON.parse(service('SELECT public.begin_player_roster_refresh(103,NULL)'))
      .playerMappingId,
    103,
    'a refresh somebody asked for ignores tiers'
  )

  // Each change lands after the choice, and the claim follows the new state.
  const changes = [
    {
      id: 101,
      claimed: false,
      change:
        "UPDATE public.player_mapping SET last_active_at=now()-interval '60 days' WHERE id=101"
    },
    {
      id: 104,
      claimed: false,
      change:
        "UPDATE public.guild_config SET enabled=false WHERE guild_code='T-OUTDATED'"
    },
    {
      id: 103,
      claimed: true,
      change:
        'UPDATE public.player_mapping SET last_active_at=now() WHERE id=103'
    },
    {
      id: 110,
      claimed: true,
      change:
        "UPDATE public.player_mapping SET guild_code='T-REALTIME' WHERE id=110"
    }
  ]
  checked('1 hour')
  const chosen = due(TIERED)
  for (const { id, claimed, change } of changes) {
    assert.equal(chosen.includes(id), !claimed)
    sql(change)
    assert.equal(claim(id) !== null, claimed, `member ${id}: ${change}`)
  }

  const raced = await Promise.all([
    concurrentService(claimSql(105, TIERED)),
    concurrentService(claimSql(105, TIERED))
  ])
  assert.equal(
    raced.filter(Boolean).length,
    1,
    'two workers that chose the same member send one request'
  )

  for (const waits of [
    `${UNIFORM},14400`,
    `${UNIFORM},NULL,43200`,
    `${UNIFORM},600,43200`,
    `${UNIFORM},43200,14400`
  ])
    assert.throws(() => due(waits), /Invalid roster selection/)
  for (const role of ['anon', 'authenticated'])
    assert.throws(() => due(TIERED, role), /permission denied/)
  assert.throws(
    () => service('SELECT public.sync_tier_for_last_visit(now())'),
    /permission denied/
  )
  assert.throws(
    () => sql('SET ROLE anon; SELECT public.recalculate_sync_tiers()'),
    /permission denied/
  )
  assert.throws(
    () => sql(migration, 'wrong_target'),
    /require the General database/
  )

  const beforeRollback = dueByAge(UNIFORM)
  sql(rollback)
  assert.deepEqual(dueByAge(UNIFORM), beforeRollback)
  assert.throws(() => due(TIERED), /does not exist/)
  assert.throws(() => due(UNIFORM, 'authenticated'), /permission denied/)
  sql(migration)
  sql(migration)
  assert.deepEqual(
    dueByAge(UNIFORM),
    beforeRollback,
    'the migration can be applied again after a rollback, and twice'
  )
  console.log(
    'PASS: tiered roster waits without the tier job, unknown visits, changes between choice and claim, unchanged callers, private roles and rollback'
  )
}
