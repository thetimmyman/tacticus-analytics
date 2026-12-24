import { beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (
  payload: Record<string, unknown>,
  context: { jobId: number; workerId: string; attempts: number }
) => Promise<Record<string, unknown> | void>

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, unknown>(),
  getPlayerResult: vi.fn(),
  selectCandidates: vi.fn(),
  beginRefresh: vi.fn(),
  persistRosterSnapshot: vi.fn(),
  rpc: vi.fn(),
  updates: [] as { values: unknown; filters: unknown[][] }[],
  players: [] as Record<string, unknown>[]
}))

function thenableQuery() {
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data: mocks.players, error: null }).then(resolve)
  }
  for (const method of ['select', 'eq', 'not', 'or']) {
    query[method] = vi.fn(() => query)
  }
  query.update = vi.fn((values: unknown) => {
    const write = { values, filters: [] as unknown[][] }
    mocks.updates.push(write)
    const chain: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ error: null }).then(resolve)
    }
    for (const method of ['eq', 'gt']) {
      chain[method] = vi.fn((...args: unknown[]) => {
        write.filters.push([method, ...args])
        return chain
      })
    }
    return chain
  })
  return query
}

vi.mock('@/app/lib/db', () => ({
  serviceDb: () => ({ from: vi.fn(() => thenableQuery()), rpc: mocks.rpc })
}))
vi.mock('@tacticus/app-core/api-key-helper', () => ({
  getPlayerApiKey: vi.fn().mockResolvedValue('decrypted-key')
}))
vi.mock('@/app/lib/api/tacticus-client', () => ({
  tacticusAPI: { getPlayerResult: mocks.getPlayerResult },
  resolveMachinesOfWar: () => []
}))
vi.mock('@/app/lib/player/roster-sync', () => ({
  persistRosterSnapshot: mocks.persistRosterSnapshot
}))
vi.mock('@/app/lib/player/roster-snapshot-store', () => ({
  selectRosterRefreshCandidates: mocks.selectCandidates,
  tryBeginPlayerRosterRefresh: mocks.beginRefresh
}))
vi.mock('@/app/lib/monitoring/sentry', () => ({
  captureSentryException: vi.fn()
}))
vi.mock('@/app/lib/jobs/dispatcher', () => ({
  registerJobHandler: (name: string, handler: unknown) =>
    mocks.handlers.set(name, handler)
}))

import { registerRosterBackfillHandler } from '@/app/lib/jobs/roster-backfill'

registerRosterBackfillHandler()
const handler = mocks.handlers.get('roster-backfill') as Handler
const run = (payload: Record<string, unknown> = {}) =>
  handler(payload, { jobId: 1, workerId: 'w', attempts: 1 })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.updates = []
  mocks.players = [
    {
      id: 11,
      user_id: 'user-1',
      player_id: 'player-1',
      display_name: 'Player 1',
      guild_code: 'GUILD',
      tacticus_api_key_encrypted: 'ciphertext',
      consecutive_api_key_failures: 0
    }
  ]
  mocks.rpc.mockResolvedValue({
    data: [{ strikes: 1, flagged: false, counted: true }],
    error: null
  })
  mocks.selectCandidates.mockImplementation(async (rows) => rows)
  mocks.beginRefresh.mockImplementation(
    async (_user: string | null, id: number) => ({
      playerMappingId: id,
      attemptId: '00000000-0000-4000-8000-000000000001',
      observedAt: '2026-01-01T00:00:00.000Z'
    })
  )
  mocks.persistRosterSnapshot.mockResolvedValue({
    status: 'applied',
    upserted: 1,
    complete: true,
    unchanged: false,
    playerPowerUpdated: true
  })
})

describe('roster-backfill and rejected player keys', () => {
  it('does not make a provider request when the roster cohort is already verified', async () => {
    mocks.selectCandidates.mockResolvedValue([])
    expect(await run()).toMatchObject({
      processed: 0,
      failed: 0,
      total: 1,
      notDue: 1,
      skipped: 1
    })
    expect(mocks.getPlayerResult).not.toHaveBeenCalled()
  })
  it('honors oldest-attempt-first order from the database', async () => {
    mocks.players.push({
      ...mocks.players[0],
      id: 12,
      player_id: 'synthetic-second'
    })
    mocks.selectCandidates.mockResolvedValue([
      mocks.players[1],
      mocks.players[0]
    ])
    mocks.getPlayerResult.mockResolvedValue({
      player: { units: [] },
      status: 200
    })
    await run()
    expect(
      mocks.persistRosterSnapshot.mock.calls.map((call) => call[4])
    ).toEqual([12, 11])
  })
  it('reports incomplete evidence as failed without a rejected-key strike', async () => {
    mocks.getPlayerResult.mockResolvedValue({
      player: { units: [] },
      status: 200
    })
    mocks.persistRosterSnapshot.mockResolvedValue({
      status: 'applied',
      complete: false
    })
    expect(await run()).toMatchObject({ processed: 0, failed: 1 })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it.each([401, 403])(
    'records a key strike when Tacticus answers %i',
    async (status) => {
      mocks.getPlayerResult.mockResolvedValue({ player: null, status })

      const result = await run()

      expect(mocks.rpc).toHaveBeenCalledWith(
        'record_player_api_key_auth_failure',
        {
          p_player_id: 'player-1',
          p_cooldown_seconds: 600,
          p_decay_seconds: 86_400,
          p_threshold: 3
        }
      )
      expect(result).toMatchObject({ processed: 0, failed: 1 })
    }
  )

  it.each([
    ['a server error', { player: null, status: 500 }],
    ['a timeout', { player: null, status: null }]
  ])('does not count %s against the key', async (_label, outcome) => {
    mocks.getPlayerResult.mockResolvedValue(outcome)

    const result = await run()

    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(result).toMatchObject({ failed: 1 })
  })

  it('syncs the roster and records no strike when the key works', async () => {
    mocks.getPlayerResult.mockResolvedValue({
      player: { details: { powerLevel: 5 }, units: [] },
      status: 200
    })

    const result = await run()

    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.persistRosterSnapshot).toHaveBeenCalledOnce()
    expect(mocks.updates).toEqual([])
    expect(result).toMatchObject({ processed: 1, failed: 0 })
  })

  it('clears earlier strikes once Tacticus accepts the key again', async () => {
    mocks.players[0].consecutive_api_key_failures = 2
    mocks.getPlayerResult.mockResolvedValue({
      player: { details: { powerLevel: 5 }, units: [] },
      status: 200
    })

    const result = await run()

    expect(mocks.updates).toEqual([
      {
        values: {
          consecutive_api_key_failures: 0,
          last_api_key_failure_at: null
        },
        filters: [
          ['eq', 'id', 11],
          ['gt', 'consecutive_api_key_failures', 0]
        ]
      }
    ])
    expect(result).toMatchObject({ processed: 1, failed: 0 })
  })

  it('still finishes the run when recording the strike fails', async () => {
    mocks.getPlayerResult.mockResolvedValue({ player: null, status: 403 })
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })

    const result = await run()

    expect(result).toMatchObject({ failed: 1 })
  })
})

describe('roster-backfill staleHours and cohort admission behavior', () => {
  it.each([{}, { staleHours: 0 }, { staleHours: -5 }, { staleHours: 'bad' }])(
    'gives a full sweep the default waits, longer for quiet guilds: %j',
    async (payload) => {
      mocks.selectCandidates.mockResolvedValue([])
      await run(payload)
      expect(mocks.selectCandidates).toHaveBeenLastCalledWith(
        expect.any(Array),
        {
          freshMs: 20 * 60_000,
          retryMs: 5 * 60_000,
          quietFreshMs: { warm: 4 * 3600 * 1000, dormant: 12 * 3600 * 1000 }
        },
        expect.anything()
      )
    }
  )

  it('keeps one default wait for a run that names a guild', async () => {
    mocks.selectCandidates.mockResolvedValue([])
    await run({ guildCode: 'GUILD' })
    expect(mocks.selectCandidates).toHaveBeenLastCalledWith(
      expect.any(Array),
      { freshMs: 20 * 60_000, retryMs: 5 * 60_000 },
      expect.anything()
    )
  })

  it.each([{}, { guildCode: 'GUILD' }, { staleHours: 4 }])(
    'claims a player under the waits that chose them: %j',
    async (payload) => {
      mocks.getPlayerResult.mockResolvedValue({ player: null, status: 500 })
      await run(payload)
      expect(mocks.beginRefresh).toHaveBeenCalledOnce()
      expect(mocks.beginRefresh.mock.calls[0]?.[2]).toEqual(
        mocks.selectCandidates.mock.calls[0]?.[1]
      )
    }
  )

  it('applies explicit staleHours calculation when supplied as a positive number', async () => {
    mocks.selectCandidates.mockResolvedValue([])

    await run({ staleHours: 4 })
    expect(mocks.selectCandidates).toHaveBeenLastCalledWith(
      expect.any(Array),
      { freshMs: 4 * 3600 * 1000, retryMs: 5 * 60_000 },
      expect.anything()
    )

    await run({ staleHours: 0.5 })
    expect(mocks.selectCandidates).toHaveBeenLastCalledWith(
      expect.any(Array),
      { freshMs: 1800 * 1000, retryMs: 300_000 },
      expect.anything()
    )
  })

  it('preserves query cohort order and does not impose client-side oldest-first sort before candidate selection', async () => {
    mocks.players = [
      {
        id: 40,
        user_id: 'u-40',
        player_id: 'p-40',
        consecutive_api_key_failures: 0
      },
      {
        id: 10,
        user_id: 'u-10',
        player_id: 'p-10',
        consecutive_api_key_failures: 0
      },
      {
        id: 25,
        user_id: 'u-25',
        player_id: 'p-25',
        consecutive_api_key_failures: 0
      }
    ]
    mocks.selectCandidates.mockResolvedValue([])

    await run({})

    const passedCohort = mocks.selectCandidates.mock.calls[0][0]
    expect(passedCohort.map((p: { id: number }) => p.id)).toEqual([40, 10, 25])
  })
})
