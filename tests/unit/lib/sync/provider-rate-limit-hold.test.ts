import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProviderRateLimitError } from '@/supabase/functions/_shared/provider-admission'

const send = vi.hoisted(() => vi.fn())
vi.mock(
  '@tacticus/app-core/logger',
  () => import('@/tests/helpers/logger-mock')
)
vi.mock('@tacticus/app-core/encryption', () => ({
  decryptApiKey: async (stored: string) => stored
}))
vi.mock('@/app/lib/sync/tacticus-api-client', () => ({
  fetchTacticusApi: send
}))

import { deferSyncJob } from '@/app/lib/sync/sync-job-defer'
import { processJob } from '@/app/lib/sync/sync-worker-service'
import { parseSyncJob } from '@/app/lib/sync/worker-utils'
import type {
  ServiceSupabaseClient,
  SyncJob,
  SyncJobType
} from '@/app/lib/sync/worker-types'

const START = Date.parse('2026-01-01T00:00:00Z')
const guildId = (guild: string) => `synthetic-id-${guild}`

interface QueueRow {
  id: string
  guild_code: string
  job_type: SyncJobType
  status: string
  worker_id: string | null
  attempts: number
  scheduled_for: string
  progress: Record<string, unknown>
}

/** The queue table with fail_job, claim_next_job and enqueue_sync as deployed. */
function queue() {
  const rows: QueueRow[] = []
  let holdReadError: { message: string } | null = null
  let guildReadError: { message: string } | null = null
  const updates: Partial<QueueRow>[] = []

  const from = (table: string) => {
    const checks: ((row: QueueRow) => boolean)[] = []
    let guild = ''
    let patch: Partial<QueueRow> | null = null
    const read = (row: QueueRow, column: string) =>
      column.startsWith('progress->>')
        ? row.progress[column.slice('progress->>'.length)]
        : row[column as keyof QueueRow]
    const run = () => {
      if (table !== 'sync_queue') return { data: null, error: null }
      const found = rows.filter((row) => checks.every((check) => check(row)))
      if (patch) {
        updates.push(patch)
        for (const row of found) Object.assign(row, patch)
        return { data: null, error: null }
      }
      return holdReadError
        ? { data: null, error: holdReadError }
        : {
            data: found.map((row) => ({
              held_until: row.progress.provider_hold_until
            })),
            error: null
          }
    }
    const chain = {
      select: () => chain,
      update: (value: Partial<QueueRow>) => {
        patch = value
        return chain
      },
      eq: (column: string, value: unknown) => {
        if (column === 'guild_code') guild = String(value)
        checks.push((row) => read(row, column) === value)
        return chain
      },
      in: (column: string, values: unknown[]) => {
        checks.push((row) => values.includes(read(row, column)))
        return chain
      },
      gt: (column: string, value: string) => {
        checks.push((row) => {
          const actual = read(row, column)
          return typeof actual === 'string' && actual > value
        })
        return chain
      },
      single: async () =>
        table === 'guild_config'
          ? {
              data: guildReadError
                ? null
                : {
                    guild_code: guild,
                    guild_id: guildId(guild),
                    api_key_encrypted: `key-${guild}`
                  },
              error: guildReadError
            }
          : {
              data: rows.find((row) => checks.every((check) => check(row))),
              error: null
            },
      then: (resolve: (value: unknown) => void) => resolve(run())
    }
    return chain
  }
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const row = rows.find(
      ({ id, worker_id, status }) =>
        id === args.p_job_id &&
        worker_id === args.p_worker_id &&
        status === 'processing'
    )
    if (!row) return { data: false, error: null }
    row.progress = args.p_progress as Record<string, unknown>
    row.worker_id = null
    if (name === 'complete_job') row.status = 'completed'
    else if (row.attempts < 3) {
      row.status = 'pending'
      row.scheduled_for = new Date(
        Date.now() + row.attempts * 60_000
      ).toISOString()
    } else row.status = 'failed'
    return { data: true, error: null }
  }
  const client = { from, rpc } as unknown as ServiceSupabaseClient

  return {
    rows,
    updates,
    client,
    breakHoldReads: () => (holdReadError = { message: 'synthetic' }),
    breakGuildReads: () => (guildReadError = { message: 'synthetic' }),
    repairReads: () => (holdReadError = guildReadError = null),
    enqueue(guild: string, job_type: SyncJobType, attempts = 0) {
      const row: QueueRow = {
        id: `job-${rows.length}`,
        guild_code: guild,
        job_type,
        status: 'pending',
        worker_id: null,
        attempts,
        scheduled_for: new Date().toISOString(),
        progress: {}
      }
      rows.push(row)
      return row
    },
    /** Claims the row as claim_next_job does. */
    claim(row: QueueRow): SyncJob {
      Object.assign(row, {
        status: 'processing',
        worker_id: 'worker',
        attempts: row.attempts + 1
      })
      const job = parseSyncJob(row)
      if (!job) throw new Error('synthetic row was not claimable')
      return job
    },
    async work(row: QueueRow) {
      return processJob(this.claim(row), client, 'worker')
    }
  }
}

const secondsAfterStart = (value: unknown) =>
  (Date.parse(String(value)) - START) / 1000
const roster = (guild: string) => ({
  json: async () => ({ guildId: guildId(guild), members: [] })
})

describe('a sync job the provider rate limited', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    send.mockReset()
    send.mockImplementation(async (_path, _key, guild: string) => roster(guild))
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  async function limited(seconds: number, attempts = 0) {
    const db = queue()
    const row = db.enqueue('GUILD_A', 'player_sync', attempts)
    send.mockRejectedValueOnce(new ProviderRateLimitError(seconds))
    await db.work(row)
    expect(send).toHaveBeenCalledTimes(1)
    return { db, row }
  }

  it('saves the full hold plus jitter in the same call as the failure', async () => {
    const { db, row } = await limited(3600)
    expect(row).toMatchObject({ status: 'pending', attempts: 1 })
    expect(secondsAfterStart(row.progress.provider_hold_until)).toBe(3600 + 15)
    // No second write that a crash could lose.
    expect(db.updates).toEqual([])
  })

  it('sends nothing when the job is claimed before the hold ends', async () => {
    const { db, row } = await limited(3600)
    vi.setSystemTime(START + 60_000)
    await db.work(row)
    expect(send).toHaveBeenCalledTimes(1)
    // The attempt is handed back, and the hold stays on record.
    expect(row).toMatchObject({ status: 'pending', attempts: 1 })
    expect(secondsAfterStart(row.scheduled_for)).toBe(3600 + 15)
    expect(secondsAfterStart(row.progress.provider_hold_until)).toBe(3600 + 15)
  })

  it('holds a new job after the last attempt failed', async () => {
    const { db, row } = await limited(3600, 2)
    expect(row.status).toBe('failed')
    vi.setSystemTime(START + 300_000)
    const next = db.enqueue('GUILD_A', 'player_sync')
    await db.work(next)
    expect(send).toHaveBeenCalledTimes(1)
    expect(next).toMatchObject({ status: 'pending', attempts: 0 })
    expect(secondsAfterStart(next.scheduled_for)).toBe(3600 + 15)
  })

  it("holds the guild's other job types", async () => {
    const { db } = await limited(3600)
    const other = db.enqueue('GUILD_A', 'realtime_sync')
    await db.work(other)
    expect(send).toHaveBeenCalledTimes(1)
    expect(secondsAfterStart(other.scheduled_for)).toBe(3600 + 15)
  })

  it("does not hold another guild's job", async () => {
    const { db } = await limited(3600)
    const other = db.enqueue('GUILD_B', 'player_sync')
    await db.work(other)
    expect(send).toHaveBeenLastCalledWith('/guild', 'key-GUILD_B', 'GUILD_B')
    expect(other.status).toBe('completed')
  })

  it('sends once more when the hold is over', async () => {
    const { db, row } = await limited(3600)
    vi.setSystemTime(START + 3_616_000)
    await db.work(row)
    expect(send).toHaveBeenCalledTimes(2)
    expect(row).toMatchObject({ status: 'completed', attempts: 2 })
  })

  it('never shortens the existing backoff when the hold is brief', async () => {
    const { row } = await limited(1, 1)
    expect(secondsAfterStart(row.scheduled_for)).toBe(120)
  })

  it('sends nothing when the hold cannot be read', async () => {
    const db = queue()
    db.breakHoldReads()
    const row = db.enqueue('GUILD_A', 'player_sync')
    await db.work(row)
    expect(send).not.toHaveBeenCalled()
    expect(row).toMatchObject({ status: 'pending', attempts: 1 })
  })

  it('keeps the hold when the job is put back for another reason', async () => {
    const { db, row } = await limited(3600)
    vi.setSystemTime(START + 60_000)
    await deferSyncJob(db.claim(row), db.client, 'worker', {
      delayMs: 30_000,
      reason: 'guild_in_flight'
    })
    expect(row.progress).toMatchObject({ reason: 'guild_in_flight' })

    vi.setSystemTime(START + 90_000)
    const other = db.enqueue('GUILD_A', 'realtime_sync')
    await db.work(other)
    await db.work(row)
    expect(send).toHaveBeenCalledTimes(1)
    expect(secondsAfterStart(other.scheduled_for)).toBe(3600 + 15)
    expect(secondsAfterStart(row.scheduled_for)).toBe(3600 + 15)
  })

  it.each(['breakGuildReads', 'breakHoldReads'] as const)(
    'keeps the hold when the next claim fails before the check (%s)',
    async (breakReads) => {
      const { db, row } = await limited(3600)
      vi.setSystemTime(START + 60_000)
      db[breakReads]()
      await db.work(row)
      db.repairReads()

      vi.setSystemTime(START + 300_000)
      await db.work(row)
      expect(send).toHaveBeenCalledTimes(1)
      expect(secondsAfterStart(row.scheduled_for)).toBe(3600 + 15)
    }
  )

  it('replaces an ended hold with the next one', async () => {
    const { db, row } = await limited(3600)
    vi.setSystemTime(START + 3_616_000)
    send.mockRejectedValueOnce(new ProviderRateLimitError(600))
    await db.work(row)
    expect(secondsAfterStart(row.progress.provider_hold_until)).toBe(
      3616 + 600 + 15
    )
  })

  it('keeps a hold of many months whole', async () => {
    const { row } = await limited(200 * 86_400)
    expect(secondsAfterStart(row.progress.provider_hold_until)).toBe(
      200 * 86_400 + 15
    )
  })

  it('stores a usable time for an absurd hold', async () => {
    const { row } = await limited(1e100)
    expect(secondsAfterStart(row.progress.provider_hold_until)).toBe(
      2 ** 31 - 1 - 30 + 15
    )
  })

  it('records no hold for other failures', async () => {
    const db = queue()
    const row = db.enqueue('GUILD_A', 'player_sync')
    send.mockRejectedValueOnce(
      Object.assign(new Error('API returned 503'), { statusCode: 503 })
    )
    await db.work(row)
    expect(row.progress).not.toHaveProperty('provider_hold_until')
    expect(secondsAfterStart(row.scheduled_for)).toBe(60)
  })
})
