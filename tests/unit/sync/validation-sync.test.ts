import { describe, expect, it, vi } from 'vitest'
import { processValidationSync } from '@/app/lib/sync/worker-jobs/validation-sync'

type Row = {
  id: number
  userId: string | null
  encounterId: number | null
  startedOn: string | null
  damageType: string
}

const row = (id: number, over: Partial<Row> = {}): Row => ({
  id,
  userId: 'player-a',
  encounterId: 1,
  startedOn: '2000-01-01T00:00:00+00:00',
  damageType: 'Battle',
  ...over
})

async function run(rows: Row[]) {
  const deletedIds = vi.fn(async (_column: string, _ids: number[]) => ({}))
  const upsert = vi.fn(async (_values: Record<string, unknown>) => ({}))
  const read = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn(async () => ({ data: rows, error: null })),
    delete: vi.fn(() => ({ in: deletedIds }))
  }
  const supabase = {
    from: vi.fn((table: string) =>
      table === 'sync_health' ? { upsert } : read
    ),
    rpc: vi.fn(async () => ({ data: [], error: null }))
  }
  const result = { errors: [] as string[], recordsProcessed: 0 }

  await processValidationSync(
    { guild_code: 'GUILD1' } as never,
    {} as never,
    supabase as never,
    result as never
  )
  return { read, deletedIds, upsert, result }
}

describe('processValidationSync', () => {
  it('reads only the most recently written battles', async () => {
    const { read } = await run([])

    expect(read.order.mock.calls).toEqual([
      ['timestamp', { ascending: false, nullsFirst: false }],
      ['startedOn', { ascending: false, nullsFirst: false }]
    ])
    expect(read.limit).toHaveBeenCalledWith(1000)
  })

  it('deletes later copies and keeps the oldest, whatever order they arrive in', async () => {
    const { deletedIds, upsert, result } = await run([
      row(3),
      row(1),
      row(2),
      row(4, { userId: 'player-b' })
    ])

    expect(deletedIds).toHaveBeenCalledWith('id', [2, 3])
    expect(result.recordsProcessed).toBe(4)
    expect(upsert.mock.calls[0]?.[0]).toMatchObject({
      duplicate_battles: 2,
      data_completeness: 50
    })
  })

  it('keeps a battle and a bomb that started in the same second', async () => {
    const { deletedIds, upsert } = await run([
      row(1),
      row(2, { damageType: 'Bomb' })
    ])

    expect(deletedIds).not.toHaveBeenCalled()
    expect(upsert.mock.calls[0]?.[0]).toMatchObject({ duplicate_battles: 0 })
  })

  it('never treats rows without a start time as copies', async () => {
    const { deletedIds } = await run([
      row(1, { startedOn: null }),
      row(2, { startedOn: null })
    ])

    expect(deletedIds).not.toHaveBeenCalled()
  })
})
