import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({ database: vi.fn() }))

vi.unmock('@/supabase/functions/_shared/provider-reset-window')
vi.mock('@/app/lib/db', () => ({ serviceDb: mocks.database }))
vi.mock('@tacticus/app-core/api-key-helper', () => ({
  getPlayerApiKey: async (row: { tacticus_api_key_encrypted: string }) =>
    row.tacticus_api_key_encrypted
}))
// The worker polls an empty queue between sleeps; the clock here stands still.
vi.mock('@/app/lib/utils/async-timeout', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/utils/async-timeout')>()),
  sleep: async () => undefined
}))
// Only the roster job: the other batch jobs have their own suites.
vi.mock('@/app/lib/jobs/register-batch-handlers', async () => {
  const roster = await import('@/app/lib/jobs/roster-backfill')
  roster.registerRosterBackfillHandler()
  return {}
})

import { POST } from '@/app/api/worker/batch/route'
import { useOutboundKillSwitchReader } from '@/app/lib/network/outbound-kill-switch'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
// Half-hour sweeps from here never touch the daily reset pause.
const START = Date.parse('2026-06-01T00:10:00Z')
const SWEEPS_PER_DAY = 48

interface Guild {
  tier: string
  enabled?: boolean
  realtime?: boolean
}
interface Member {
  id: number
  guild: string
  lastVisit: number | null
  keyIsValid?: boolean
  strikes?: number
  attemptId?: string
  attemptedAt?: number
  verifiedAt?: number
}
interface RefreshArgs {
  p_fresh_seconds: number
  p_retry_seconds: number
  p_require_enabled_guild: boolean
  p_warm_fresh_seconds?: number
  p_dormant_fresh_seconds?: number
}

let guilds: Record<string, Guild>
let members: Member[]
let rejectedKeys: Set<number>
let sends: { at: number; member: number }[]
let queued: Record<string, unknown> | null
let queueUpdates: Record<string, unknown>[]
/** Answers as the database did before tiers mattered to roster checks. */
let tiersIgnored: boolean
/** Runs after players are chosen and before the first one is claimed. */
let betweenChoosingAndClaiming: () => void

/**
 * Restates the database rule, so these tests cover the application around it.
 * scripts/dev/pgtap-controls/roster-refresh-tiers.mjs tests the SQL itself.
 */
function waitSeconds(code: string, args: RefreshArgs): number {
  const normal = args.p_fresh_seconds
  const warm = args.p_warm_fresh_seconds
  const dormant = args.p_dormant_fresh_seconds
  const guild = guilds[code]
  if (tiersIgnored || !warm || !dormant || !guild || guild.realtime)
    return normal
  const visits = members
    .filter((member) => member.guild === code)
    .map((member) => member.lastVisit ?? 0)
  const age = Date.now() - Math.max(...visits)
  const seen = age < 7 * DAY ? 'active' : age < 30 * DAY ? 'warm' : 'dormant'
  const wait = (tier: string) =>
    tier === 'dormant' ? dormant : tier === 'warm' ? warm : normal
  return Math.min(wait(guild.tier), wait(seen))
}

function due(ids: number[], args: RefreshArgs): Member[] {
  const olderThan = (at: number | undefined, seconds: number) =>
    at === undefined || at < Date.now() - seconds * 1000
  return members
    .filter(
      (member) =>
        ids.includes(member.id) &&
        (!args.p_require_enabled_guild ||
          guilds[member.guild]?.enabled !== false) &&
        olderThan(member.verifiedAt, waitSeconds(member.guild, args)) &&
        olderThan(member.attemptedAt, args.p_retry_seconds)
    )
    .sort((a, b) => (a.attemptedAt ?? 0) - (b.attemptedAt ?? 0) || a.id - b.id)
}

function memberById(id: unknown): Member {
  const member = members.find((candidate) => candidate.id === id)
  if (!member) throw new Error('Unknown synthetic member')
  return member
}

function begin(member: Member) {
  member.attemptId = crypto.randomUUID()
  member.attemptedAt = Date.now()
  return {
    playerMappingId: member.id,
    attemptId: member.attemptId,
    observedAt: new Date().toISOString()
  }
}

function answerRpc(name: string, args: Record<string, unknown>): unknown {
  const refresh = args as unknown as RefreshArgs
  switch (name) {
    case 'claim_next_work_job': {
      const payload = queued
      queued = null
      return (
        payload && { id: 1, job_type: 'roster-backfill', payload, attempts: 1 }
      )
    }
    case 'complete_work_job':
      return true
    case 'get_player_roster_refresh_candidates': {
      const chosen = due(args.p_mapping_ids as number[], refresh)
      betweenChoosingAndClaiming()
      return chosen.map((member) => member.id)
    }
    case 'try_begin_player_roster_refresh': {
      const [member] = due([args.p_player_mapping_id as number], refresh)
      return member ? begin(member) : null
    }
    case 'persist_player_roster_snapshot': {
      const member = memberById(args.p_player_mapping_id)
      const current = member.attemptId === args.p_attempt_id
      if (current && args.p_complete) member.verifiedAt = member.attemptedAt
      return {
        status: current ? 'applied' : 'superseded',
        upserted: 0,
        playerPowerUpdated: false,
        unchanged: current,
        complete: current && args.p_complete === true
      }
    }
    case 'record_player_api_key_auth_failure': {
      const member = memberById(Number(args.p_player_id))
      member.strikes = (member.strikes ?? 0) + 1
      member.keyIsValid = member.strikes < 3
      return [
        { strikes: member.strikes, flagged: !member.keyIsValid, counted: true }
      ]
    }
    default:
      throw new Error(`Unexpected call to ${name}`)
  }
}

function table(name: string) {
  let guildCode: unknown
  const rows = () =>
    name === 'hero_mappings'
      ? [{ id: 10, unit_id: 'synthetic-hero' }]
      : members
          .filter(
            (member) =>
              member.keyIsValid !== false &&
              (guildCode === undefined || member.guild === guildCode)
          )
          .map((member) => ({
            id: member.id,
            user_id: null,
            player_id: String(member.id),
            display_name: null,
            guild_code: member.guild,
            tacticus_api_key_encrypted: `key-${member.id}`,
            consecutive_api_key_failures: 0
          }))
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data: rows(), error: null }).then(resolve),
    maybeSingle: async () => ({ data: { id: 1 }, error: null }),
    update: (patch: Record<string, unknown>) => {
      queueUpdates.push(patch)
      return query
    },
    eq: (column: string, value: unknown) => {
      if (column === 'guild_code') guildCode = value
      return query
    }
  }
  for (const method of ['select', 'not', 'in']) query[method] = () => query
  return query
}

/** One cron tick: the job goes in through the worker's own route. */
async function sweep(payload: Record<string, unknown> = {}) {
  queued = payload
  const response = await POST(
    new NextRequest('http://localhost/api/worker/batch', {
      method: 'POST',
      headers: { authorization: 'Bearer synthetic-cron-secret' }
    })
  )
  return (await response.json()) as Record<string, unknown>
}

const sweepTime = (index: number) => START + index * 30 * MINUTE

/** Sweeps every half hour and returns how many requests each sweep sent. */
async function runSweeps(count: number): Promise<number[]> {
  const perSweep: number[] = []
  for (let index = 0; index < count; index++) {
    vi.setSystemTime(sweepTime(index))
    const before = sends.length
    expect(await sweep()).toMatchObject({ jobsSucceeded: 1, jobsFailed: 0 })
    perSweep.push(sends.length - before)
  }
  return perSweep
}

const sentFor = (id: number) => sends.filter((s) => s.member === id).length

function resetWorld() {
  guilds = {
    ACTIVE: { tier: 'active' },
    WARM: { tier: 'warm' },
    DORMANT: { tier: 'dormant' },
    // Still stored as dormant although one member came back yesterday.
    OUTDATED: { tier: 'dormant' },
    REALTIME: { tier: 'dormant', realtime: true },
    DISABLED: { tier: 'active', enabled: false }
  }
  members = [
    { id: 1, guild: 'ACTIVE', lastVisit: START - DAY },
    { id: 2, guild: 'WARM', lastVisit: START - 10 * DAY },
    { id: 3, guild: 'DORMANT', lastVisit: START - 60 * DAY },
    { id: 4, guild: 'OUTDATED', lastVisit: null },
    { id: 5, guild: 'OUTDATED', lastVisit: START - DAY },
    { id: 6, guild: 'REALTIME', lastVisit: null },
    { id: 7, guild: 'DISABLED', lastVisit: START - DAY }
  ]
  sends = []
  queued = null
  queueUpdates = []
  rejectedKeys = new Set()
  tiersIgnored = false
  betweenChoosingAndClaiming = () => undefined
}

/** Leaves one guild's members, so a test reads as a single story. */
function onlyGuild(code: string) {
  members = members.filter((member) => member.guild === code)
}

beforeEach(() => {
  resetWorld()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(START)
  vi.stubEnv('CRON_SECRET', 'synthetic-cron-secret')
  vi.stubEnv('PROVIDER_ADMISSION_MODE', 'off')
  vi.stubEnv('PROVIDER_RESET_WINDOW_UTC', '')
  useOutboundKillSwitchReader(async () => 'public')
  mocks.database.mockReturnValue({
    from: table,
    rpc: (name: string, args: Record<string, unknown>) => {
      const answer = Promise.resolve({
        data: answerRpc(name, args),
        error: null
      })
      return Object.assign(answer, { abortSignal: () => answer })
    }
  })
  // The only way out of the process, so this counts physical requests.
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const key = new Headers(init?.headers).get('x-api-key') ?? ''
      const member = Number(key.replace('key-', ''))
      sends.push({ at: Date.now(), member })
      if (rejectedKeys.has(member)) return new Response(null, { status: 401 })
      return Response.json({
        player: {
          details: { powerLevel: 1 },
          units: [{ id: 'synthetic-hero', rank: 1, progressionIndex: 0 }]
        }
      })
    })
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  useOutboundKillSwitchReader(null)
})

it('sends less for quiet guilds over a day and never more in any sweep', async () => {
  tiersIgnored = true
  const before = await runSweeps(SWEEPS_PER_DAY)
  expect(sends).toHaveLength(6 * SWEEPS_PER_DAY)

  resetWorld()
  const after = await runSweeps(SWEEPS_PER_DAY)

  after.forEach((count, index) =>
    expect(count).toBeLessThanOrEqual(before[index] ?? 0)
  )
  const perMember = Object.fromEntries(
    members.map((member) => [member.id, sentFor(member.id)])
  )
  expect(perMember).toEqual({
    1: SWEEPS_PER_DAY, // active
    2: 6, // warm: the first sweep past four hours
    3: 2, // dormant: the first sweep past twelve hours
    4: SWEEPS_PER_DAY, // stored tier contradicted by a guildmate's visit
    5: SWEEPS_PER_DAY,
    6: SWEEPS_PER_DAY, // realtime
    7: 0 // disabled
  })
})

it.each<[string, () => void]>([
  [
    'a member visits, even if the stored tier was not updated',
    () => {
      memberById(3).lastVisit = Date.now()
    }
  ],
  [
    'the stored tier says active again',
    () => {
      guilds.DORMANT = { tier: 'active' }
    }
  ],
  [
    'the member moves to an active guild',
    () => {
      memberById(3).guild = 'ACTIVE'
    }
  ],
  [
    'the stored tier is missing or unknown',
    () => {
      guilds.DORMANT = { tier: '' }
    }
  ]
])('checks a guild at the normal pace again once %s', async (_label, wake) => {
  members = members.filter((member) => [1, 3].includes(member.id))
  await runSweeps(3)
  expect(sentFor(3)).toBe(1)

  vi.setSystemTime(sweepTime(3) - MINUTE)
  wake()
  for (const index of [3, 4]) {
    vi.setSystemTime(sweepTime(index))
    await sweep()
  }
  expect(sentFor(3)).toBe(3)
})

it('does not slow a run that names a guild or an age', async () => {
  onlyGuild('DORMANT')
  await sweep()
  vi.setSystemTime(sweepTime(1))
  await sweep()
  expect(sentFor(3)).toBe(1)

  await sweep({ guildCode: 'DORMANT' })
  expect(sentFor(3)).toBe(2)

  vi.setSystemTime(sweepTime(2))
  await sweep({ staleHours: 0.25 })
  expect(sentFor(3)).toBe(3)
})

it.each<[string, () => void]>([
  [
    'the guild turned quiet',
    () => {
      guilds.ACTIVE = { tier: 'dormant' }
      memberById(1).lastVisit = START - 60 * DAY
    }
  ],
  [
    'the guild was disabled',
    () => {
      guilds.ACTIVE = { tier: 'active', enabled: false }
    }
  ],
  [
    'another worker claimed the member',
    () => {
      begin(memberById(1))
    }
  ]
])('sends nothing if %s after the choice was made', async (_label, change) => {
  onlyGuild('ACTIVE')
  await sweep()
  expect(sends).toHaveLength(1)

  vi.setSystemTime(sweepTime(1))
  betweenChoosingAndClaiming = change
  expect(await sweep()).toMatchObject({ jobsSucceeded: 1, jobsFailed: 0 })
  expect(sends).toHaveLength(1)
})

it('retries a rejected key no more often than before and then stops', async () => {
  const run = async () => {
    onlyGuild('DORMANT')
    rejectedKeys.add(3)
    await runSweeps(6)
    return sends.map((send) => send.at)
  }
  tiersIgnored = true
  const before = await run()
  resetWorld()

  expect(await run()).toEqual(before)
  expect(before).toEqual([sweepTime(0), sweepTime(1), sweepTime(2)])
  expect(memberById(3).keyIsValid).toBe(false)
})

it('sends nothing and records no attempt during the daily reset pause', async () => {
  vi.setSystemTime('2026-06-01T23:58:00Z')
  await sweep()
  expect(sends).toEqual([])
  expect(members.filter((member) => member.attemptedAt)).toEqual([])
  // The job goes back to the queue with its attempt returned.
  expect(queueUpdates).toHaveLength(1)
  expect(queueUpdates[0]).toMatchObject({ status: 'pending', attempts: 0 })
})
