import { describe, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import {
  compareLineups,
  prepareLineups,
  groupPlayerLineups,
  playerLineupKey,
  type AtlasBenchmark,
  type PlayerLineup
} from '@/app/lib/meta/performance-comparison'

const lineup: PlayerLineup = {
  team_hash: 'lineup',
  team_composition: 'Alpha, Beta',
  meta_team: 'Other',
  rarity: 'Legendary',
  rarity_set: 'L2',
  set_num: 2,
  boss_type: 'Example',
  boss_name: 'Example',
  encounter_index: 0,
  attack_count: 3,
  avg_damage: 90
}
const benchmark: AtlasBenchmark = {
  team_hash: 'lineup',
  rarity: 'Legendary',
  set_num: 2,
  boss_type: 'Example',
  encounter_index: 0,
  attack_count: 20,
  season: '42',
  damage_avg: 100,
  damage_p75: 120,
  damage_p90: 142
}

const options = { season: '42', minAttacks: 3, minGapPct: 10, limit: 10 }

function report(
  teams: PlayerLineup[],
  references = [benchmark],
  opts = options
) {
  return compareLineups(groupPlayerLineups(teams), references, opts)
}

describe('lineup comparisons', () => {
  it('weights batches with the same team and encounter before checking the sample size', () => {
    const teams = [
      { ...lineup, attack_count: 1, avg_damage: 30, encounter_index: null },
      { ...lineup, attack_count: 2, avg_damage: 60 },
      { ...lineup, attack_count: 2, set_num: 3 },
      { ...lineup, attack_count: 2, encounter_index: 1 }
    ]
    expect(report(teams)).toMatchObject({
      summary: {
        teams_analyzed: 3,
        teams_skipped_low_attacks: 2,
        gaps_found: 1
      },
      gaps: [
        {
          attack_count: 3,
          player_avg_damage: 50,
          meta_attack_count: 20,
          gap_percentage: 50,
          percentile: 25
        }
      ]
    })
    expect(teams[0]?.avg_damage).toBe(30)
  })
  it('keeps each fight and lineup separate even for names with punctuation', () => {
    const keys = [
      lineup,
      { ...lineup, team_hash: 'lineup::Example', boss_type: 'Here' },
      { ...lineup, boss_type: 'Example::Here' },
      { ...lineup, rarity: 'Mythic' },
      { ...lineup, set_num: 3 },
      { ...lineup, encounter_index: 1 }
    ].map(playerLineupKey)
    expect(new Set(keys).size).toBe(keys.length)
  })
  it.each([
    { team_hash: 'other' },
    { boss_type: 'Different' },
    { rarity: 'Mythic' },
    { season: '40' },
    { set_num: 3 },
    { encounter_index: 2 },
    { attack_count: 19 },
    { attack_count: null },
    { damage_avg: null },
    { damage_avg: 0 }
  ])(
    'reports missing matches instead of changing the baseline for %o',
    (change) => {
      expect(report([lineup], [{ ...benchmark, ...change }])).toMatchObject({
        all_teams: [],
        summary: {
          teams_analyzed: 1,
          teams_with_meta_data: 0,
          teams_no_meta_match: 1,
          overall_percentile: null
        }
      })
    }
  )
  it('shows a measured zero, omits unknown thresholds and skips unreliable estimates', () => {
    const zero = report(
      [{ ...lineup, avg_damage: 0 }],
      [{ ...benchmark, damage_p75: null, damage_p90: null }]
    )
    expect(zero).toMatchObject({
      all_teams: [
        {
          player_avg_damage: 0,
          vs_average_pct: -100,
          meta_p75_damage: null,
          meta_p90_damage: null,
          percentile: null,
          tier: null
        }
      ],
      summary: {
        overall_percentile: null,
        overall_tier: null,
        teams_with_meta_data: 1,
        gaps_found: 1
      }
    })
    expect(
      report([lineup], [{ ...benchmark, damage_p75: 96 }]).all_teams[0]
        ?.percentile
    ).toBeNull()
    expect(
      report([lineup], [{ ...benchmark, damage_p90: 119 }]).all_teams[0]
        ?.percentile
    ).toBeNull()
  })
  it('counts a ten percent shortfall despite binary rounding of a fractional average', () => {
    const result = report(
      [{ ...lineup, avg_damage: 100001 * 0.9 }],
      [{ ...benchmark, damage_avg: 100001 }]
    )
    expect(result.summary.gaps_found).toBe(1)
  })

  it('uses the exact threshold and limits only the legacy shortlist', () => {
    const teams = [90.04, 90, 12, 100, 121, 142].map((avg_damage, index) => ({
      ...lineup,
      avg_damage,
      team_hash: String(index)
    }))
    const result = report(
      teams,
      teams.map(({ team_hash }) => ({ ...benchmark, team_hash })),
      { ...options, limit: 1 }
    )
    expect(result.gaps).toHaveLength(1)
    expect(result.gaps[0]?.gap_percentage).toBe(88)
    expect(result.all_teams).toHaveLength(6)
    expect(result.all_teams.filter((t) => t.is_gap)).toHaveLength(2)
    expect(result.summary).toMatchObject({
      total_improvement_potential: 88,
      gaps_found: 2,
      watch_list: [{ team_hash: '0' }]
    })
    expect(result.summary.top_performers).toHaveLength(2)
    expect(result.all_teams.find((t) => t.team_hash === '3')).toMatchObject({
      vs_average_pct: 0,
      percentile: 50
    })
  })
  it('keeps the measured tier distribution independent of unestimated results', () => {
    const result = report(
      [
        { ...lineup, avg_damage: 142 },
        { ...lineup, team_hash: 'second' }
      ],
      [benchmark, { ...benchmark, team_hash: 'second', damage_p75: null }]
    )
    expect(result.summary).toMatchObject({
      overall_percentile: 90,
      overall_tier: 'excellent',
      tier_distribution: { excellent: 1 },
      teams_estimated: 1,
      teams_with_meta_data: 2
    })
  })
})

describe('batched lineup reports', () => {
  it('keeps first details, last seasonal reference and stable ties across the lookup', () => {
    const rows = Array.from({ length: 512 }, (_, i) => ({
      ...lineup,
      team_hash: i % 2 ? 'Alpha' : 'Zulu',
      boss_name: String(i)
    }))
    const refs = [
      { ...benchmark, team_hash: 'Zulu', damage_avg: 200 },
      { ...benchmark, team_hash: 'Alpha' },
      { ...benchmark, team_hash: 'Zulu' },
      { ...benchmark, team_hash: 'Alpha', season: '41', damage_avg: 300 }
    ]
    const expected = report(rows, refs)
    const groups = vi.fn(() => Float64Array.of(0, 768, 90, 1, 768, 90))
    const scores = vi.fn(() => Float64Array.of(2, 45, -10, 1, 45, -10))
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      lineup_groups: groups,
      lineup_scores: scores
    })
    try {
      const prepared = prepareLineups(rows)
      expect(prepared.compare(refs, options)).toEqual(expected)
      expect(expected.gaps.map((row) => row.boss_name)).toEqual(['1', '0'])
      expect(groups).toHaveBeenCalledTimes(1)
      expect(scores).toHaveBeenCalledTimes(1)
      scores.mockReturnValueOnce(Float64Array.of(99))
      expect(prepared.compare(refs, options)).toEqual(expected)
      groups.mockImplementationOnce(() => {
        throw new Error('unavailable')
      })
      expect(prepareLineups(rows).compare(refs, options)).toEqual(expected)
      prepareLineups(rows.slice(0, 2)).compare(refs, options)
      expect(groups).toHaveBeenCalledTimes(2)
    } finally {
      registerWasmSolver(null)
    }
  })
})

it('ranks a large report once and preserves locale ties in the gap shortlist', () => {
  const rows = Array.from({ length: 1024 }, (_, i) => ({
    ...lineup,
    team_hash: 'Team-' + (1024 - i),
    attack_count: i === 0 ? 1 : 3
  }))
  const refs = rows.map(({ team_hash }) => ({ ...benchmark, team_hash }))
  const expected = report(rows, refs)
  const ids = rows.map((_, i) => i)
  const ranked = vi.fn(() =>
    Float64Array.from([...ids.flatMap((i) => [i, 45, -10]), ...ids, ...ids])
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    lineup_groups: () =>
      Float64Array.from(rows.flatMap((r, i) => [i, r.attack_count, 90])),
    lineup_scores: () => Float64Array.from(ids.flatMap((i) => [i, 45, -10])),
    lineup_rankings: ranked
  })
  try {
    const prepared = prepareLineups(rows)
    expect(prepared.compare(refs, options)).toEqual(expected)
    expect(ranked).toHaveBeenCalledTimes(1)
    ranked.mockReturnValueOnce(Float64Array.of(0))
    expect(prepared.compare(refs, options)).toEqual(expected)
  } finally {
    registerWasmSolver(null)
  }
})
