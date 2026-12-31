import type { SupabaseClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import { prepareHeraldTransitions } from '@/app/lib/herald/transition-preparation'

vi.mock('@/app/lib/herald/predict', () => ({
  predictAvailabilityFromDefeats: async () => [],
  predictMainAvailableAfterPrimesCleared: async () => []
}))

const rows = [
  {
    season_number: '42',
    level: 'L2',
    sub_bosses: {
      sub1_skip: true,
      sub2_kill_threshold_pct: '12.5',
      ping_mode: 'per_side'
    }
  }
]
const tokens = [
  {
    boss_name: 'Alpha',
    rarity: 'Legendary',
    set: 2,
    encounter_id: 2,
    skip: true
  }
]
const ok = (data: unknown) => ({ data, error: null })
const failed = { data: null, error: { message: 'unavailable' } }

function fixture(responses: unknown[] = [], tokenResult: unknown = ok(tokens)) {
  const reads: string[][] = []
  const supabase = {
    from(table: string) {
      return {
        select() {
          return this
        },
        eq() {
          return table === 'herald_boss_availability' ? ok([]) : this
        },
        in(_column: string, ids: string[]) {
          if (table === 'boss_target_tokens') return tokenResult
          reads.push([...ids])
          const response = responses.shift() ?? ok(rows)
          if (response instanceof Error) throw response
          return response
        }
      }
    }
  } as unknown as SupabaseClient
  const run = (seasons = ['42'], full = true) => {
    const battles = seasons.map((Season) => ({ Season }))
    return prepareHeraldTransitions({
      supabase,
      guildCode: 'sample',
      invocationId: 'test',
      battles,
      allBattles: full ? battles : undefined
    })
  }
  return { run, reads, supabase }
}

const expected = {
  killThresholdMap: new Map([['42|L2|2', 12.5]]),
  pingModesPerSeason: new Map([['42|L2', 'per_side']]),
  skippedPrimesForPredict: new Map([
    ['42', new Set(['L2_Sub1', 'Alpha|L2_Sub2'])]
  ]),
  defeatTransitions: [],
  availabilityTransitions: []
}

it('shares planner rows across three independent rules within one preparation', async () => {
  const { run, reads } = fixture()
  expect(await run()).toEqual(expected)
  expect(reads).toEqual([['42']])
  expect(await run()).toEqual(expected)
  expect(reads).toHaveLength(2)
})

it.each([failed, ok(null), new Error('offline')])(
  'retries unavailable thresholds for pings and shares the recovery',
  async (first) => {
    const { run, reads } = fixture([first])
    expect(await run()).toEqual({ ...expected, killThresholdMap: new Map() })
    expect(reads).toHaveLength(2)
  }
)

it('keeps token skips when the planner stays unavailable', async () => {
  const { run, reads } = fixture([failed, failed, failed])
  expect(await run()).toEqual({
    ...expected,
    killThresholdMap: new Map(),
    pingModesPerSeason: new Map(),
    skippedPrimesForPredict: new Map([['42', new Set(['Alpha|L2_Sub2'])]])
  })
  expect(reads).toHaveLength(3)
})

it('keeps planner skips when tokens fail', async () => {
  const { run, reads } = fixture([], failed)
  expect(await run()).toEqual({
    ...expected,
    skippedPrimesForPredict: new Map([['42', new Set(['L2_Sub1'])]])
  })
  expect(reads).toHaveLength(1)
})

it('reuses empty results and preserves the requested IDs and order without prediction', async () => {
  const { run, reads } = fixture([ok([]), ok([])])
  expect(await run(['043', '42', '043'], false)).toEqual({
    ...expected,
    killThresholdMap: new Map(),
    pingModesPerSeason: new Map(),
    skippedPrimesForPredict: new Map()
  })
  expect(reads).toEqual([['043', '42']])
})

it.each([true, false])(
  'matches season sets even when the threshold defeat comes first (full stream %s)',
  async (full) => {
    const { supabase, reads } = fixture()
    const nowMs = 1_700_000_000_000
    const battles = [
      { Season: '43' },
      {
        Season: '42',
        type: 'Alpha',
        rarity: 'Legendary',
        set: 1,
        encounterIndex: 2,
        remainingHp: 12,
        maxHp: 100,
        completedOn: nowMs
      }
    ]
    const result = await prepareHeraldTransitions({
      supabase,
      guildCode: 'sample',
      invocationId: 'test',
      battles,
      allBattles: full ? battles : undefined,
      nowMs
    })
    expect(result.defeatTransitions).toMatchObject([
      { season: 42, boss_type: 'Alpha' }
    ])
    expect(result.skippedPrimesForPredict.get('42')).toEqual(
      expected.skippedPrimesForPredict.get('42')
    )
    expect(result.skippedPrimesForPredict.has('43')).toBe(full)
    expect(reads).toEqual(full ? [['43', '42']] : [['43', '42'], ['42']])
  }
)
