import { progressionChoices } from '@/app/lib/meta/dag-progression/choices'
import { progressionScores } from '@/app/lib/meta/dag-progression/scores'
import { reachablePaths } from '@/app/lib/meta/dag-progression/reachable-paths'
import {
  buildHeroScores,
  findClosestTeamByOverlap
} from '@/app/lib/meta/dag-progression/team-analysis'
import { parseTeamComposition } from '@/app/lib/meta/team-coverage'
import { registerWasmSolver } from '@/packages/solver-core/src/wasmLoader'
import {
  buildRosterLookup,
  evaluateStrengthState,
  getStrengthThresholdsForRaritySet
} from '@/app/lib/meta/roster-strength'
import { DagBatch } from '@/app/lib/meta/dag-progression/batch'
import { describe, expect, it, vi } from 'vitest'
import { resolveDagProgression } from '@/app/lib/meta/dag-progression'

type TableData = {
  meta_atlas_data: Array<Record<string, any>>
  meta_atlas_dag_edges: Array<Record<string, any>>
}

class MockQuery {
  private filters: Array<(row: Record<string, any>) => boolean> = []
  private orderBy: { field: string; ascending: boolean } | null = null
  private limitCount: number | null = null

  constructor(private rows: Array<Record<string, any>>) {}

  select(_columns: string) {
    return this
  }

  eq(field: string, value: any) {
    this.filters.push((row) => row[field] === value)
    return this
  }

  gte(field: string, value: number) {
    this.filters.push((row) => row[field] >= value)
    return this
  }

  gt(field: string, value: number) {
    this.filters.push((row) => row[field] > value)
    return this
  }

  in(field: string, values: any[]) {
    this.filters.push((row) => values.includes(row[field]))
    return this
  }

  order(field: string, options?: { ascending?: boolean }) {
    this.orderBy = {
      field,
      ascending: options?.ascending ?? true
    }
    return this
  }

  limit(count: number) {
    this.limitCount = count
    return this
  }

  maybeSingle() {
    return Promise.resolve(this.singleResult())
  }

  single() {
    return Promise.resolve(this.singleResult())
  }

  then<
    TResult1 = { data: Array<Record<string, any>>; error: null },
    TResult2 = never
  >(
    resolve?:
      | ((value: {
          data: Array<Record<string, any>>
          error: null
        }) => TResult1 | PromiseLike<TResult1>)
      | null,
    reject?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return Promise.resolve(this.result()).then(resolve, reject)
  }

  private applyFilters() {
    let rows = [...this.rows]
    for (const filter of this.filters) {
      rows = rows.filter(filter)
    }
    if (this.orderBy) {
      const { field, ascending } = this.orderBy
      rows.sort((a, b) => {
        const aValue = a[field] ?? 0
        const bValue = b[field] ?? 0
        return ascending ? aValue - bValue : bValue - aValue
      })
    }
    if (this.limitCount != null) {
      rows = rows.slice(0, this.limitCount)
    }
    return rows
  }

  private result() {
    return { data: this.applyFilters(), error: null }
  }

  private singleResult() {
    const rows = this.applyFilters()
    return { data: rows[0] ?? null, error: null }
  }
}

const createSupabaseMock = (tables: TableData) => ({
  from: (table: keyof TableData) => new MockQuery(tables[table] ?? [])
})

const createTeamRow = (overrides: Record<string, any>) => ({
  team_hash: 'team',
  team_composition: 'Alpha, Beta, Delta, ExampleFive, Gamma',
  meta_team: 'Meta',
  damage_p90: 0,
  attack_count: 40,
  boss_type: 'boss-1',
  boss_unit_id: null,
  encounter_index: 1,
  rarity_set: 'L1',
  season: 'S1',
  ...overrides
})

const expectResult = (result: any) => {
  if (result && 'error' in result) {
    throw new Error(`Unexpected error: ${result.error}`)
  }
  return result
}

describe('resolveDagProgression', () => {
  it('builds a roster baseline when no fully owned teams exist', async () => {
    const topTeam = 'Alpha, Beta, Gamma, Delta, ExampleFive'
    const otherTeam = 'Zeta, Eta, Theta, Iota, Kappa'
    const supabase = createSupabaseMock({
      meta_atlas_data: [
        createTeamRow({
          team_hash: 'team-top',
          team_composition: topTeam,
          meta_team: 'Meta',
          damage_p90: 1000
        }),
        createTeamRow({
          team_hash: 'team-alt',
          team_composition: otherTeam,
          meta_team: 'Alt',
          damage_p90: 900
        })
      ],
      meta_atlas_dag_edges: []
    })

    const result = expectResult(
      await resolveDagProgression(supabase as any, {
        bossType: 'boss-1',
        encounterIndex: 1,
        raritySet: 'L1',
        season: 'S1',
        roster: ['Alpha', 'Gamma', 'Zeta', 'Eta', 'Lambda'],
        minAttacks: 0
      })
    )

    expect(result.best_buildable_team).toBe('Alpha, Gamma, Zeta, Eta, Lambda')
    expect(result.best_buildable_info?.damage_p90).toBe(1000)
    expect(result.is_optimal).toBe(false)
    expect(result.is_optimal_from_roster).toBe(false)
  })

  it('marks optimal and clears upgrade path when current exceeds target damage', async () => {
    const currentTeam = 'Alpha, Beta, Delta, ExampleFive, Gamma'
    const metaTeam = 'Eta, Iota, Kappa, Theta, Zeta'
    const supabase = createSupabaseMock({
      meta_atlas_data: [
        createTeamRow({
          team_hash: 'team-current',
          team_composition: currentTeam,
          meta_team: 'Off Meta',
          damage_p90: 1200000
        }),
        createTeamRow({
          team_hash: 'team-meta',
          team_composition: metaTeam,
          meta_team: 'Meta',
          damage_p90: 900000
        })
      ],
      meta_atlas_dag_edges: [
        {
          from_team_hash: 'team-current',
          to_team_hash: 'team-meta',
          swapped_out: 'Alpha',
          swapped_in: 'Zeta',
          from_damage_p90: 1200000,
          to_damage_p90: 900000,
          damage_gain: 50000,
          boss_type: 'boss-1',
          encounter_index: 1,
          rarity_set: 'L1',
          season: 'S1'
        }
      ]
    })

    const result = expectResult(
      await resolveDagProgression(supabase as any, {
        bossType: 'boss-1',
        encounterIndex: 1,
        raritySet: 'L1',
        season: 'S1',
        currentTeam,
        roster: ['Eta', 'Iota', 'Kappa', 'Theta', 'Zeta'],
        minAttacks: 0
      })
    )

    expect(result.is_optimal).toBe(true)
    expect(result.upgrade_path).toHaveLength(0)
  })

  it('returns a linear upgrade path for standard data', async () => {
    const currentTeam = 'Alpha, Bravo, Charlie, Delta, Echo'
    const nextTeam = 'Alpha, Bravo, Charlie, Delta, Foxtrot'
    const finalTeam = 'Alpha, Bravo, Charlie, Delta, Golf'
    const supabase = createSupabaseMock({
      meta_atlas_data: [
        createTeamRow({
          team_hash: 'team-current',
          team_composition: currentTeam,
          meta_team: 'Current',
          damage_p90: 100000
        }),
        createTeamRow({
          team_hash: 'team-next',
          team_composition: nextTeam,
          meta_team: 'Next',
          damage_p90: 150000
        }),
        createTeamRow({
          team_hash: 'team-final',
          team_composition: finalTeam,
          meta_team: 'Meta',
          damage_p90: 200000
        })
      ],
      meta_atlas_dag_edges: [
        {
          from_team_hash: 'team-current',
          to_team_hash: 'team-next',
          swapped_out: 'Echo',
          swapped_in: 'Foxtrot',
          from_damage_p90: 100000,
          to_damage_p90: 150000,
          damage_gain: 50000,
          boss_type: 'boss-1',
          encounter_index: 1,
          rarity_set: 'L1',
          season: 'S1'
        },
        {
          from_team_hash: 'team-next',
          to_team_hash: 'team-final',
          swapped_out: 'Foxtrot',
          swapped_in: 'Golf',
          from_damage_p90: 150000,
          to_damage_p90: 200000,
          damage_gain: 50000,
          boss_type: 'boss-1',
          encounter_index: 1,
          rarity_set: 'L1',
          season: 'S1'
        }
      ]
    })

    const result = expectResult(
      await resolveDagProgression(supabase as any, {
        bossType: 'boss-1',
        encounterIndex: 1,
        raritySet: 'L1',
        season: 'S1',
        currentTeam,
        minAttacks: 0
      })
    )

    expect(result.upgrade_path).toHaveLength(2)
    expect(result.target_team).toBe(finalTeam)
    expect(result.total_damage_increase).toBe(100000)
  })

  it('keeps zero-gain steps so the DAG path does not stall', async () => {
    const currentTeam = 'Alpha, Bravo, Charlie, Delta, Echo'
    const nextTeam = 'Alpha, Bravo, Charlie, Delta, Foxtrot'
    const finalTeam = 'Alpha, Bravo, Charlie, Delta, Golf'
    const supabase = createSupabaseMock({
      meta_atlas_data: [
        createTeamRow({
          team_hash: 'team-current',
          team_composition: currentTeam,
          meta_team: 'Current',
          damage_p90: 100000
        }),
        createTeamRow({
          team_hash: 'team-next',
          team_composition: nextTeam,
          meta_team: 'Next',
          damage_p90: 100000
        }),
        createTeamRow({
          team_hash: 'team-final',
          team_composition: finalTeam,
          meta_team: 'Meta',
          damage_p90: 150000
        })
      ],
      meta_atlas_dag_edges: [
        {
          from_team_hash: 'team-current',
          to_team_hash: 'team-next',
          swapped_out: 'Echo',
          swapped_in: 'Foxtrot',
          from_damage_p90: 100000,
          to_damage_p90: 100000,
          damage_gain: 0,
          boss_type: 'boss-1',
          encounter_index: 1,
          rarity_set: 'L1',
          season: 'S1'
        },
        {
          from_team_hash: 'team-next',
          to_team_hash: 'team-final',
          swapped_out: 'Foxtrot',
          swapped_in: 'Golf',
          from_damage_p90: 100000,
          to_damage_p90: 150000,
          damage_gain: 50000,
          boss_type: 'boss-1',
          encounter_index: 1,
          rarity_set: 'L1',
          season: 'S1'
        }
      ]
    })

    const result = expectResult(
      await resolveDagProgression(supabase as any, {
        bossType: 'boss-1',
        encounterIndex: 1,
        raritySet: 'L1',
        season: 'S1',
        currentTeam,
        minAttacks: 0
      })
    )

    expect(result.upgrade_path).toHaveLength(2)
    expect(result.target_team).toBe(finalTeam)
  })
})

it('shares only successful boss reads across rarities and preserves independent group results', async () => {
  const rarities = ['L1', 'L2', 'L4', 'M1']
  const roster = ['Alpha', 'Beta', 'Gamma', 'Delta', 'ExampleFive'].map(
    (name) => ({
      name,
      rank: 17,
      abilities: [{ level: 42 }, { level: 42 }]
    })
  )
  const tables = {
    meta_atlas_data: rarities.map((rarity_set, i) =>
      createTeamRow({ rarity_set, damage_p90: 100 + i })
    ),
    meta_atlas_dag_edges: []
  }
  const db = createSupabaseMock(tables)
  const counts = new Map<string, number>()
  const client = {
    from(table: keyof TableData | 'boss_mapping') {
      const n = (counts.get(table) ?? 0) + 1
      counts.set(table, n)
      if (table !== 'boss_mapping') return db.from(table)
      const query = new MockQuery([
        { boss_name: 'Example', boss_type: 'boss-1', encounter_index: 1 }
      ])
      if (n === 1)
        Object.assign(query, {
          maybeSingle: async () => ({
            error: { message: 'temporary' },
            data: null
          })
        })
      return query
    }
  }
  const batch = new DagBatch(client as never, roster, rarities)
  for (const raritySet of rarities) {
    const input = {
      bossType: 'boss-1',
      encounterIndex: 1,
      season: 'S1',
      roster,
      raritySet,
      minAttacks: 37
    }
    const baseline = await resolveDagProgression(db as never, input)
    const actual = await resolveDagProgression(client as never, input, {
      batch
    })
    expect(actual).toEqual(baseline)
    expect(expectResult(actual).filters.min_attacks).toBe(37)
  }
  expect(Object.fromEntries(counts)).toEqual({
    boss_mapping: 2,
    meta_atlas_data: 4,
    meta_atlas_dag_edges: 4
  })
})

it('scores all distinct cutoffs once and falls back on invalid or trapped batches', async () => {
  const roster = [
    {
      name: 'Alpha Prime',
      rank: 30,
      abilities: [{ level: 50 }, { level: 50 }, { level: 30 }]
    },
    {
      name: 'Beta',
      category: 'Machine',
      abilities: [{ level: 50 }, { level: 50 }, { level: 1 }]
    },
    { name: 'Gamma', rank: 30, abilities: [{ level: 42 }] },
    { name: 'Delta', category: 'MoW', abilities: [] }
  ]
  const rarities = ['L1', 'L2', 'L4', 'M4']
  const inputs = rarities.map(getStrengthThresholdsForRaritySet)
  const codes = ['Invalid', 'Weak', 'Suitable', 'Strong', 'Optimal']
  const expected = inputs.map((t) =>
    roster.map((entry) => evaluateStrengthState(entry, t))
  )
  const packed = Uint8Array.from(
    [expected[0], expected[2], expected[3]].flat(),
    (state) => codes.indexOf(state!)
  )
  const run = vi
    .fn()
    .mockReturnValueOnce(packed)
    .mockReturnValueOnce(new Uint8Array(packed.length).fill(99))
    .mockImplementationOnce(() => {
      throw new Error('trap')
    })
  registerWasmSolver({
    solve_raid_assignments_json: vi.fn(),
    progression_strength: run
  })
  try {
    for (let n = 1; n <= 3; n++) {
      const batch = new DagBatch({} as never, roster, rarities)
      const lookup = batch.rosterLookup()
      expect(lookup.find('Alpha')?.raw).toBe(roster[0])
      for (const [i, t] of inputs.entries()) {
        const evaluate = await batch.evaluator(t)
        expect(roster.map((entry) => evaluate(entry, t))).toEqual(expected[i])
      }
      expect(run).toHaveBeenCalledTimes(n)
    }
    expect(run).toHaveBeenCalledWith(
      Float64Array.of(0, 30, 1, NaN, 0, 30, 1, NaN),
      Uint32Array.of(0, 3, 6, 7, 7),
      Float64Array.of(50, 50, 30, 50, 50, 1, 42),
      expect.any(Float64Array)
    )
    expect(run.mock.calls[0]?.[3]).toHaveLength(18)
  } finally {
    registerWasmSolver(null)
  }
})

it('packs six slots per team and looks up each distinct name once', () => {
  const teams = Array.from({ length: 1024 }, (_, i) => ({
    team_hash: String(i),
    composition: 'A, B, C, D, E + F',
    metaTeam: null,
    damageP90: i
  }))
  const names = teams.map(() => ['A', 'B', 'C', 'D', 'E', 'F'])
  const find = vi.fn(() => true)
  const run = vi.fn((rows: Uint32Array, damage: Float64Array) => {
    expect(rows).toHaveLength(7168)
    expect([...rows.slice(-7)]).toEqual([0, 2, 2, 2, 2, 2, 2])
    expect(damage[1023]).toBe(1023)
    return Uint32Array.of(1024, 1024, 1, 1024)
  })
  expect(progressionChoices(teams.slice(0, 255), names, find, run)).toBeNull()
  expect(run).not.toHaveBeenCalled()
  const result = progressionChoices(teams, names, find, run)
  expect(result?.topOwned).toBe(teams[1023])
  expect(result?.byGroup.get(null)?.low).toBe(teams[0])
  expect(find).toHaveBeenCalledTimes(6)
})

it('keeps stable group and global ownership choices across a batch or trap', async () => {
  const rows = Array.from({ length: 256 }, (_, i) =>
    createTeamRow({
      team_hash: 'team-' + i,
      team_composition: i % 2 ? 'Beta + Missing' : 'Alpha + Machine',
      meta_team: i % 2 ? null : 'Group',
      damage_p90: i % 4
    })
  )
  const db = createSupabaseMock({
    meta_atlas_data: rows,
    meta_atlas_dag_edges: []
  })
  const resolve = () =>
    resolveDagProgression(db as never, {
      bossType: 'boss-1',
      encounterIndex: 1,
      season: 'S1',
      raritySet: 'L1',
      roster: [{ name: 'Alpha Prime' }, { name: 'Machine' }, { name: 'Beta' }]
    })
  const baseline = await resolve()
  expect(expectResult(baseline).best_buildable_info.id).toBe('team-2')
  const run = vi
    .fn()
    .mockReturnValueOnce(Uint32Array.of(3, 3, 1, 3, 4, 0, 0))
    .mockReturnValueOnce(Uint32Array.of(3, 3, 1, 3, 999, 0, 0))
    .mockImplementationOnce(() => {
      throw new Error('trap')
    })
  const paths = vi.fn(() => new Uint32Array(rows.length))
  registerWasmSolver({
    solve_raid_assignments_json: vi.fn(),
    progression_choices: run,
    progression_scores: () =>
      Float64Array.of(
        0,
        1,
        128,
        1,
        1,
        128,
        0,
        2,
        128,
        1,
        2,
        128,
        0,
        8,
        256,
        2,
        8,
        256
      ),
    progression_paths: paths
  })
  try {
    for (let i = 0; i < 3; i++) expect(await resolve()).toEqual(baseline)
    expect(run).toHaveBeenCalledTimes(3)
    expect(paths).toHaveBeenCalledTimes(1)
    expect([...run.mock.calls[0]![0].slice(0, 14)]).toEqual([
      0, 2, 2, 0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0
    ])
  } finally {
    registerWasmSolver(null)
  }
})

it('recovers swap spelling and rejects malformed, tied and cross-group targets', () => {
  const teams = Array.from({ length: 256 }, (_, i) => ({
    team_hash: String(i),
    metaTeam: i % 2 ? 'other' : null,
    composition: i < 2 ? 'A, B, b!' : 'A, C, c!',
    damageP90: i < 2 ? 1 : 2
  }))
  const units = teams.map((t) => parseTeamComposition(t.composition).units)
  const choices = progressionChoices(
    teams,
    units,
    () => true,
    () => Uint32Array.of(3, 3, 1, 3, 4, 2, 4)
  )!
  const scores = progressionScores(
    teams,
    units,
    units.map((u) => u.length),
    () => true,
    () => Float64Array.of(0, 1, 1)
  )!
  const run = vi.fn(() => new Uint32Array(256).fill(3, 0, 1).fill(4, 1, 2))
  const paths = reachablePaths(teams, units, choices, scores, run)
  expect(run).toHaveBeenCalledTimes(1)
  expect(paths?.size).toBe(2)
  expect(paths?.get('0')).toMatchObject({
    to_team_hash: '2',
    swapped_out: 'b!',
    swapped_in: 'c!'
  })
  for (const target of [1, 4, 257]) {
    expect(
      reachablePaths(teams, units, choices, scores, () =>
        new Uint32Array(256).fill(target, 0, 1)
      )
    ).toBeNull()
  }
  expect(
    reachablePaths(teams, units, choices, scores, () => new Uint32Array())
  ).toBeNull()
  expect(
    reachablePaths(teams, units, choices, scores, () => {
      throw new Error('trap')
    })
  ).toBeNull()
})

it('retains first owned aliases and machine roles per group, including duplicate overlap', () => {
  const teams = Array.from({ length: 256 }, (_, i) => ({
    team_hash: String(i),
    composition: i % 2 ? 'A, A + B' : 'Missing + A-',
    metaTeam: i % 2 ? 'group' : null,
    damageP90: 1
  }))
  const lookup = buildRosterLookup(['A', 'A-', 'B'])
  const units = teams.map((t) => parseTeamComposition(t.composition).units)
  const counts = units.map((u) => u.length - 1)
  const run = vi.fn((_rows: Int32Array) =>
    Float64Array.of(0, 2, 384, 1, 2, 128, 2, 8, 256, 0, 10, 128, 2, 10, 128)
  )
  const find = vi.fn(lookup.find)
  expect(progressionScores(teams.slice(1), units, counts, find, run)).toBeNull()
  expect(run).not.toHaveBeenCalled()
  const scores = progressionScores(teams, units, counts, find, run)!
  expect(find).toHaveBeenCalledTimes(4)
  expect([...run.mock.calls[0]![0].slice(0, 14)]).toEqual([
    1, -1, 2, 0, 0, 0, 0, 2, 2, 2, 3, 0, 0, 0
  ])
  expect([...scores.global]).toEqual([...buildHeroScores(teams, lookup)])
  for (const key of [null, 'group']) {
    expect(scores.byGroup.get(key)).toEqual(
      buildHeroScores(
        teams.filter((t) => t.metaTeam === key),
        lookup
      )
    )
  }
  const overlap = vi.fn(
    (_rows: Int32Array, _damage: Float64Array, _baseline: Int32Array) => 2
  )
  expect(scores.closest(['A'], overlap)).toBe(
    findClosestTeamByOverlap(teams, 'A')
  )
  expect(overlap.mock.calls[0]![2]).toEqual(Int32Array.of(2))
  expect(scores.closest(['A'], () => 257)).toBeNull()
  expect(
    progressionScores(teams, units, counts, find, () =>
      Float64Array.of(0, 1, 1)
    )
  ).toBeNull()
  expect(
    progressionScores(teams, units, counts, find, () => {
      throw new Error('trap')
    })
  ).toBeNull()
})
