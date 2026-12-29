import { describe, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import {
  analyzeRoster,
  normalizeUnitName,
  type MetaAtlasTeam
} from '@/app/lib/roster-development/analysis'

const buildRoster = (heroes: string[]) => new Set(heroes.map(normalizeUnitName))

describe('analyzeRoster', () => {
  it('ranks all bosses together and preserves coverage and close-team ties', () => {
    const teams = Array.from({ length: 16384 }, (_, i) => ({
      boss_type: 'Boss' + (i % 2),
      team_composition: ['A, B', 'A, C', 'C, D', 'A, B, C'][i % 4]!,
      damage_p90: i % 5 || null,
      damage_avg: i % 7,
      attack_count: i
    }))
    const input = {
      teams,
      roster: buildRoster(['A', 'B']),
      memberRosters: [buildRoster(['A', 'B']), buildRoster(['C'])]
    }
    const expected = analyzeRoster(input)
    const rank = vi.fn(() => {
      // The two interleaved bosses are packed in first-appearance order.
      return Uint32Array.from(
        ['Boss0', 'Boss1'].flatMap((boss, g) =>
          expected.recommendations_by_boss
            .find((b) => b.boss_type === boss)!
            .lineups.map((row) => g * 8192 + Math.floor(row.attack_count! / 2))
        )
      )
    })
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      atlas_rank: rank
    })
    try {
      expect(analyzeRoster(input)).toEqual(expected)
      expect(rank).toHaveBeenCalledTimes(1)
      rank.mockReturnValue(new Uint32Array(16384))
      expect(analyzeRoster(input)).toEqual(expected)
    } finally {
      registerWasmSolver(null)
    }
  })
  it('ranks missing heroes by impact', () => {
    const roster = buildRoster(['Eldryon', 'Bellator', 'Calandis'])
    const teams: MetaAtlasTeam[] = [
      {
        boss_type: 'Mortarion',
        team_composition: 'Eldryon, Bellator, Maugan Ra',
        damage_p90: 1200,
        damage_avg: 900,
        attack_count: 40,
        rarity: 'L',
        rarity_set: 'M5'
      },
      {
        boss_type: 'Mortarion',
        team_composition: 'Bellator, Calandis, Aleph-Null',
        damage_p90: 900,
        damage_avg: 700,
        attack_count: 32,
        rarity: 'L',
        rarity_set: 'M5'
      }
    ]

    const result = analyzeRoster({ teams, roster })
    expect(result.gaps.length).toBe(2)
    expect(result.gaps[0]!.hero_name).toBe('Maugan Ra')
    expect(result.gaps[1]!.hero_name).toBe('Aleph-Null')
    expect(result.gaps[0]!.damage_boost_potential).toBeGreaterThan(
      result.gaps[1]!.damage_boost_potential!
    )
  })

  it('builds coverage and recommendations per boss', () => {
    const roster = buildRoster(['Eldryon', 'Bellator', 'Calandis'])
    const teams: MetaAtlasTeam[] = [
      {
        boss_type: 'Mortarion',
        team_composition: 'Eldryon, Bellator, Maugan Ra',
        damage_p90: 1200,
        damage_avg: 900,
        attack_count: 40,
        rarity: 'L',
        rarity_set: 'M5'
      },
      {
        boss_type: 'Szarekh',
        team_composition: 'Eldryon, Bellator, Calandis',
        damage_p90: 800,
        damage_avg: 600,
        attack_count: 35,
        rarity: 'L',
        rarity_set: 'M5'
      }
    ]

    const result = analyzeRoster({ teams, roster })
    expect(result.coverage_by_boss.length).toBe(2)

    const szarekhCoverage = result.coverage_by_boss.find(
      (boss) => boss.boss_type === 'Szarekh'
    )
    expect(szarekhCoverage?.teams_available).toBe(1)

    const recommendations = result.recommendations_by_boss.find(
      (boss) => boss.boss_type === 'Szarekh'
    )
    expect(recommendations?.available_teams.length).toBe(1)
    expect(recommendations?.available_teams[0]?.composition).toContain(
      'Eldryon'
    )
  })
})

describe('lineup availability', () => {
  const sample: MetaAtlasTeam = {
    boss_type: 'Magnus',
    rarity: 'Mythic',
    rarity_set: 'M3',
    team_composition: 'Hero A, Hero B + Example Engine',
    damage_p90: 21000,
    damage_avg: 15000,
    attack_count: 49,
    encounter_index: 1,
    sub_boss_name: 'Abraxas'
  }
  const complete = ['Hero A', 'Hero B', 'Example Engine']
  it('batches unit samples and preserves missing names and first boss order', () => {
    const teams = Array.from({ length: 2048 }, (_, i) => ({
      ...sample,
      boss_type: i % 2 ? 'A' : 'B',
      team_composition:
        i % 2 ? 'Hero A, HERO B + Example Engine' : sample.team_composition,
      damage_p90: i % 2 ? null : 0,
      damage_avg: i % 4 === 1 ? 1.5 : null
    }))
    const roster = buildRoster(['Hero A', 'Example Engine'])
    const member = new Set(roster)
    const run = () => analyzeRoster({ teams, roster, memberRosters: [member] })
    const expected = run()
    const probes = vi.spyOn(member, 'has')
    const record = [0, 2048, 1536, 768, 2, 0, 1]
    const output = Float64Array.from([
      ...record,
      ...record,
      ...record,
      ...teams.map((_, i) => 3 * i + 1)
    ])
    const batch = vi.fn(() => output)
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      roster_samples: batch,
      lineup_summary: () => Uint32Array.from({ length: 4096 }, (_, i) => i % 2)
    })
    try {
      withMembers([complete])
      withMembers([], teams)
      expect(batch).not.toHaveBeenCalled()
      expect(run()).toEqual(expected)
      expect(batch).toHaveBeenCalledTimes(1)
      expect(probes).toHaveBeenCalledTimes(3)
      batch.mockReturnValueOnce(output.slice(0, -1))
      expect(run()).toEqual(expected)
      batch.mockImplementationOnce(() => {
        throw new Error('trap')
      })
      expect(run()).toEqual(expected)
    } finally {
      registerWasmSolver(null)
    }
  })
  function withMembers(members: string[][], teams = [sample]) {
    return analyzeRoster({
      teams,
      roster: buildRoster(members.flat()),
      memberRosters: members.map(buildRoster)
    })
  }
  it('packs shared units once including machines and rejects a corrupt batch', () => {
    const teams = Array.from({ length: 100 }, () => sample)
    const memberRosters = Array.from({ length: 30 }, (_, i) =>
      buildRoster(i % 2 ? complete : complete.slice(0, 2))
    )
    const probes = memberRosters.map((member) => vi.spyOn(member, 'has'))
    const probeCount = () =>
      probes.reduce((sum, probe) => sum + probe.mock.calls.length, 0)
    const run = () =>
      analyzeRoster({ teams, memberRosters, roster: buildRoster(complete) })
    const expected = run()
    expect(probeCount()).toBe(9000)
    for (const probe of probes) probe.mockClear()
    const counts = Uint32Array.from({ length: 200 }, (_, i) => (i % 2 ? 0 : 15))
    const batch = vi.fn(
      (
        _offsets: Uint32Array,
        _units: Uint32Array,
        _owned: Uint8Array,
        _width: number
      ) => counts
    )
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      lineup_summary: batch
    })
    try {
      expect(run()).toEqual(expected)
      expect(batch).toHaveBeenCalledTimes(1)
      expect(probeCount()).toBe(90)
      const [offsets, units, owned, width] = batch.mock.calls[0]!
      expect(width).toBe(30)
      expect([...owned.slice(60)]).toEqual(
        Array.from({ length: 30 }, (_, i) => i % 2)
      )
      expect(offsets.byteLength + units.byteLength + owned.byteLength).toBe(
        1694
      )
      expect(counts.byteLength).toBe(800)
      for (const invalid of [
        [31, 0],
        [0, 4],
        [0, 0],
        [1, 1]
      ]) {
        counts.set(invalid, 198)
        expect(run()).toEqual(expected)
      }
      batch.mockReturnValueOnce(counts.slice(0, -1))
      expect(run()).toEqual(expected)
      batch.mockImplementationOnce(() => {
        throw new Error('trap')
      })
      expect(run()).toEqual(expected)
    } finally {
      registerWasmSolver(null)
    }
  })

  it('uses only the summary for tied teams and skips native work without readable rosters', () => {
    const teams = [sample, { ...sample, team_composition: 'Hero B' }]
    const members = [['Hero A', 'Hero B'], ['Example Engine'], []]
    const expected = withMembers(members, teams)
    const matrix = vi.fn(() => new Uint32Array())
    const summary = vi.fn(() => Uint32Array.of(0, 1, 1, 0))
    const legacy = {
      solve_raid_assignments_json: () => '',
      lineup_missing: matrix
    }
    registerWasmSolver(legacy)
    try {
      expect(withMembers(members, teams)).toEqual(expected)
      registerWasmSolver({ ...legacy, lineup_summary: summary })
      expect(
        withMembers([], teams).recommendations_by_boss[0]?.lineups
      ).toMatchObject([
        { complete_rosters: 0, fewest_missing: null },
        { complete_rosters: 0, fewest_missing: null }
      ])
      expect(summary).not.toHaveBeenCalled()
      const report = withMembers(members, teams)
      expect(report).toEqual(expected)
      expect(report.recommendations_by_boss[0]?.lineups).toMatchObject([
        {
          composition: sample.team_composition,
          complete_rosters: 0,
          fewest_missing: 1
        },
        { composition: 'Hero B', complete_rosters: 1, fewest_missing: 0 }
      ])
      expect(summary).toHaveBeenCalledTimes(1)
      expect(matrix).not.toHaveBeenCalled()
    } finally {
      registerWasmSolver(null)
    }
  })

  it('keeps collective ownership separate from lineups held by a single roster', () => {
    const report = withMembers([['Hero A', 'Hero B'], ['Example Engine']])
    expect(report.coverage_by_boss[0]).toMatchObject({
      teams_available: 0,
      teams_covered: 1,
      coverage_pct: 0
    })
    expect(report.recommendations_by_boss[0]).toMatchObject({
      available_teams: [],
      close_teams: [
        { fewest_missing: 1, complete_rosters: 0, missing_units: [] }
      ],
      lineups: [
        {
          encounter_index: 1,
          sub_boss_name: 'Abraxas',
          fewest_missing: 1,
          complete_rosters: 0
        }
      ]
    })
    expect(report.gaps).toEqual([])
  })
  it('counts completed lineups without exposing the owners', () => {
    const report = withMembers([complete, complete, ['Hero B']])
    expect(report.coverage_by_boss[0]).toMatchObject({
      teams_available: 1,
      teams_covered: 1,
      coverage_pct: 100
    })
    expect(report.recommendations_by_boss[0]?.available_teams[0]).toMatchObject(
      { complete_rosters: 2, fewest_missing: 0 }
    )
    expect(report.recommendations_by_boss[0]?.close_teams).toHaveLength(0)
  })
  it('retains every sampled lineup even if a shortlist is full or more than two units are missing', () => {
    const report = withMembers(
      [['Example']],
      Array.from({ length: 8 }, (_, i) => ({
        ...sample,
        damage_p90: 30000 + i
      }))
    )
    const result = report.recommendations_by_boss[0]
    expect(result?.lineups).toHaveLength(8)
    expect(result?.available_teams).toHaveLength(0)
    expect(result?.close_teams).toHaveLength(0)
    expect(result?.lineups[0]).toMatchObject({
      fewest_missing: 3,
      missing_units: complete
    })
  })
  it('keeps machines and missing values separate and counts a unit only once per lineup', () => {
    const report = withMembers(
      [['Hero A', 'Hero B']],
      [
        {
          ...sample,
          damage_p90: null,
          team_composition: 'Hero A, Hero A, Hero B + Example Engine'
        }
      ]
    )
    expect(report.gaps).toHaveLength(1)
    expect(report.gaps[0]).toMatchObject({
      hero_name: 'Example Engine',
      damage_boost_potential: 15000
    })
    expect(report.development_priorities).toHaveLength(2)
    expect(report.development_priorities[0]?.appears_in_meta_teams).toBe(1)
    expect(report.recommendations_by_boss[0]?.lineups[0]).toMatchObject({
      damage_p90: null,
      damage_avg: 15000,
      missing_units: ['Example Engine']
    })
  })
  it('keeps a measured zero distinct from no damage benchmark', () => {
    const result = withMembers(
      [['Hero B']],
      [
        {
          ...sample,
          team_composition: 'Hero A, Hero B + Hero B',
          damage_p90: null,
          damage_avg: null
        },
        { ...sample, team_composition: 'Hero B', damage_p90: 0 }
      ]
    )
    expect(result.gaps[0]?.damage_boost_potential).toBeNull()
    expect(result.development_priorities[0]).toMatchObject({
      appears_in_meta_teams: 2,
      measured_teams: 1,
      damage_potential: 0,
      priority_score: 0
    })
    expect(result.recommendations_by_boss[0]?.lineups[1]?.composition).toBe(
      'Hero A, Hero B'
    )
  })

  it('matches known aliases before counting a gap', () => {
    const report = analyzeRoster({
      teams: [
        { ...sample, team_composition: 'Alias, Hero B + Example Engine' }
      ],
      roster: buildRoster(complete),
      memberRosters: [buildRoster(complete)],
      canonicalNameByNormalized: new Map([['alias', 'Hero A']])
    })
    expect(report.gaps).toHaveLength(0)
    expect(report.development_priorities.map((x) => x.hero_name)).toContain(
      'Hero A'
    )
    expect(report.recommendations_by_boss[0]?.lineups[0]?.composition).toBe(
      sample.team_composition
    )
  })
  it('does not claim a whole guild is missing units without a readable roster', () => {
    const report = withMembers([])
    expect(report.gaps).toHaveLength(0)
    expect(
      report.recommendations_by_boss[0]?.lineups[0]?.fewest_missing
    ).toBeNull()
  })
})
