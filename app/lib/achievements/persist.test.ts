import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { evaluateAndPersistAchievements } from './persist'

const evaluate = vi.hoisted(() => vi.fn())
vi.mock('./evaluate', () => ({ evaluateAchievements: evaluate }))
vi.mock('@/app/lib/logging', () => ({
  createComponentLogger: () => ({ info: vi.fn(), warn: vi.fn() })
}))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  evaluate.mockReset()
})

function fixture(userId: string) {
  const upsert = vi.fn(async () => ({
    error: null as null | { code: string; message: string }
  }))
  const db = {
    from: (table: string) =>
      table === 'player_mapping'
        ? {
            data: [{ player_id: userId, user_id: userId }],
            select() {
              return this
            },
            eq() {
              return this
            }
          }
        : { upsert }
  } as unknown as TypedSupabaseClient
  const run = async (keys: string[], strict = false) => {
    upsert.mockClear()
    evaluate.mockResolvedValueOnce(
      keys.map((achievement_key) => ({ achievement_key }))
    )
    await evaluateAndPersistAchievements(db, 'guild', { strict })
    const calls = upsert.mock.calls as unknown as [
      { achievement_key: string }[]
    ][]
    return calls.flatMap(([rows]) => rows.map((row) => row.achievement_key))
  }
  return { run, upsert }
}

it('inserts only keys this process has not written', async () => {
  const { run, upsert } = fixture('unchanged')
  expect(await run(['a', 'b'])).toEqual(['a', 'b'])
  expect(await run(['a', 'b'])).toEqual([])
  expect(upsert).not.toHaveBeenCalled()
  // A lapsed recent-activity tier must not trigger a rewrite.
  expect(await run(['a'])).toEqual([])
  expect(await run(['a', 'b', 'c'])).toEqual(['c'])
  expect(await run(['c'])).toEqual([])
})

it('retries a failed insert on the next evaluation', async () => {
  const { run, upsert } = fixture('retry')
  upsert.mockResolvedValueOnce({ error: { code: 'x', message: 'down' } })
  expect(await run(['a'])).toEqual(['a'])
  expect(await run(['a'])).toEqual(['a'])
  expect(await run(['a'])).toEqual([])
})

it('writes everything again after a day', async () => {
  const { run } = fixture('expiry')
  await run(['a'])
  vi.advanceTimersByTime(23 * 60 * 60 * 1000)
  expect(await run(['a', 'b'])).toEqual(['b'])
  vi.advanceTimersByTime(60 * 60 * 1000)
  expect(await run(['a', 'b'])).toEqual(['a', 'b'])
})

it('always writes for a strict refresh', async () => {
  const { run } = fixture('strict')
  await run(['a'])
  expect(await run(['a'], true)).toEqual(['a'])
})

it('keeps every column of the raid history read in its covering index', () => {
  const source = readFileSync('app/lib/achievements/evaluate.ts', 'utf8')
  const selected = /from\('EOT_GR_data'\)\s*\.select\(\s*'([^']+)'/.exec(source)
  const migration = readFileSync(
    'supabase/migrations/20261229120000_eot_gr_data_user_history_covering_index.sql',
    'utf8'
  )
  const index = /USING btree \(([^)]+)\)\s*INCLUDE \(([^)]+)\)/.exec(migration)
  const indexed = `${index![1]},${index![2]}`.match(/"\w+"/g)!
  for (const column of selected![1]!.split(','))
    expect(indexed).toContain(`"${column}"`)
})
