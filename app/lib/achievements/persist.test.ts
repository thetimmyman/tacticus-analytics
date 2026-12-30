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

function fixture(userId: string, ...others: string[]) {
  const upsert = vi.fn(async () => ({
    error: null as null | { code: string; message: string }
  }))
  const state = {
    power: 1,
    inputs: vi.fn(async () => ({
      data: null as null | { mapping_id: number; inputs: string }[],
      error: null as null | { message: string }
    }))
  }
  state.inputs.mockResolvedValue({ data: null, error: { message: 'missing' } })
  const db = {
    rpc: (_name: string, _args: { p_mapping_ids: number[] }) => state.inputs(),
    from: (table: string) =>
      table === 'player_mapping'
        ? {
            get data() {
              return [userId, ...others].map((id, index) => ({
                id: 7 + index,
                player_id: id,
                user_id: id,
                player_power: state.power
              }))
            },
            select() {
              return this
            },
            eq() {
              return this
            }
          }
        : { upsert }
  } as unknown as TypedSupabaseClient
  const stored = (...inputs: string[]) =>
    state.inputs.mockResolvedValue({
      data: inputs.map((text, index) => ({
        mapping_id: 7 + index,
        inputs: text
      })),
      error: null
    })
  const evaluateGuild = (strict = false) =>
    evaluateAndPersistAchievements(db, 'guild', { strict })
  const run = async (keys: string[], strict = false) => {
    upsert.mockClear()
    evaluate.mockReset()
    evaluate.mockResolvedValueOnce(
      keys.map((achievement_key) => ({ achievement_key }))
    )
    await evaluateGuild(strict)
    const calls = upsert.mock.calls as unknown as [
      { achievement_key: string }[]
    ][]
    return calls.flatMap(([rows]) => rows.map((row) => row.achievement_key))
  }
  return { run, evaluateGuild, upsert, state, stored }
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

it('evaluates a member again only when something they are judged by changed', async () => {
  const { run, state, stored } = fixture('inputs')
  stored('one battle')
  expect(await run(['a'])).toEqual(['a'])
  expect(evaluate).toHaveBeenCalledOnce()

  expect(await run(['a', 'b'])).toEqual([])
  expect(evaluate).not.toHaveBeenCalled()

  stored('two battles')
  expect(await run(['a', 'b'])).toEqual(['b'])
  state.power = 2
  expect(await run(['a', 'b', 'c'])).toEqual(['c'])

  vi.advanceTimersByTime(24 * 60 * 60 * 1000)
  expect(await run(['a'])).toEqual(['a'])
})

it('still evaluates the members after one it skips', async () => {
  const { evaluateGuild, stored } = fixture('idle', 'busy')
  evaluate.mockResolvedValue([{ achievement_key: 'a' }])
  stored('same', 'one battle')
  await evaluateGuild()
  evaluate.mockClear()
  stored('same', 'two battles')
  await evaluateGuild()
  expect(evaluate.mock.calls.map((call) => call[1])).toEqual(['busy'])
})

it('skips a member who has unlocked nothing yet', async () => {
  const { run, stored } = fixture('nothing')
  stored('no battles')
  await run([])
  await run([])
  expect(evaluate).not.toHaveBeenCalled()
})

it('evaluates again after a failed read or a failed insert', async () => {
  const { run, evaluateGuild, upsert, stored } = fixture('failures')
  stored('one battle')
  evaluate.mockRejectedValueOnce(new Error('read failed'))
  await evaluateGuild()
  expect(await run(['a'])).toEqual(['a'])

  stored('two battles')
  upsert.mockResolvedValueOnce({ error: { code: 'x', message: 'down' } })
  expect(await run(['a', 'b'])).toEqual(['b'])
  expect(await run(['a', 'b'])).toEqual(['b'])
  // Reads must throw, or a partial evaluation would be remembered as complete.
  expect(evaluate.mock.calls[0]?.[3]).toMatchObject({ strict: true })
})

it('evaluates everyone while the inputs cannot be read', async () => {
  const { run } = fixture('unreadable')
  await run(['a'])
  await run(['a'])
  expect(evaluate).toHaveBeenCalledOnce()
  expect(evaluate.mock.calls[0]?.[3]).toMatchObject({ strict: false })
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
