import { expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { analyzeGuildMembers } from '@/app/lib/officer-briefing/analyze-member'

vi.mock('@/app/lib/member-labels-server', () => ({}))

it('matches ordered wildcard and exact templates with a single guild batch', async () => {
  const base = {
    boss_type: 'Boss',
    encounter_index: 0,
    rarity_set: 'L1',
    season: '7',
    attack_count: 30
  }
  const row = (
    team_hash: string,
    team_composition: string,
    damage_avg: number
  ) => ({ ...base, team_hash, team_composition, damage_avg, meta_team: null })
  const used = row('used', 'Beta', 100)
  const atlas = [
    used,
    { ...row('first', 'Alpha + Machine', 200), rarity_set: 'L2' },
    row('second', 'Alpha', 200),
    row('unknown', 'Alpha, Unknown', 400),
    row('empty', ' + Machine', 500),
    { ...row('prime', 'Alpha', 600), encounter_index: 1 },
    { ...row('other', 'Alpha', 700), boss_type: 'Other' }
  ]
  const query = {
    select: () => query,
    in: () => query,
    gte: () => query,
    not: () => ({ data: atlas })
  }
  const supabase = {
    from: (table: string) =>
      table === 'meta_atlas_data'
        ? query
        : {
            select: () => ({
              data: ['Alpha', 'Beta'].map((display_name) => ({
                display_name,
                unit_id: display_name.toLowerCase()
              }))
            })
          },
    rpc: (fn: string, args: { p_player_name: string }) => ({
      data:
        fn === 'get_player_team_usage'
          ? [
              {
                ...used,
                avg_damage: 90,
                boss_name: 'Boss',
                rarity_set: args.p_player_name === 'Exact' ? 'L1' : null
              }
            ]
          : ['Exact', 'Any'].map((player_display_name) => ({
              player_display_name,
              unit_id: 'alpha',
              stars: 1
            }))
    })
  } as unknown as Parameters<typeof analyzeGuildMembers>[0]['supabase']
  const run = () =>
    analyzeGuildMembers({
      supabase,
      season: '7',
      guildCode: 'Sample',
      displayNames: ['Exact', 'Any', 'Absent'],
      nowMs: 0
    })
  const reference = await run()
  expect(reference.get('Exact')?.headline?.bestFieldable?.composition).toBe(
    'Alpha'
  )
  expect(reference.get('Any')?.headline?.bestFieldable?.composition).toBe(
    'Alpha + Machine'
  )
  expect(reference.get('Absent')?.headline?.expectedForBestFieldable).toBe(100)
  const batch = vi.fn(
    (
      offsets: Uint32Array,
      units: Uint32Array,
      owned: Uint8Array,
      members: number
    ) => {
      const result = new Uint32Array((offsets.length - 1) * members)
      for (let i = 0; i < result.length; i++) {
        const team = Math.floor(i / members)
        result[i] = units
          .slice(offsets[team], offsets[team + 1])
          .filter((id) => !owned[id * members + (i % members)]).length
      }
      return result
    }
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    lineup_missing: batch
  })
  try {
    expect(await run()).toEqual(reference)
    expect(batch).toHaveBeenCalledTimes(1)
  } finally {
    registerWasmSolver(null)
  }
})

it('selects the first used row and best fieldable row across a large guild in one call', async () => {
  const { selectTemplates } =
    await import('@/app/lib/officer-briefing/select-templates')
  const used = { team_hash: 'used', lineup: null, damage_avg: 20 }
  const other = { team_hash: 'other', lineup: 0, damage_avg: 20 }
  const rows = [other, used, ...Array.from({ length: 510 }, () => other)]
  const requests = Array.from({ length: 30 }, (_, member) => ({
    member,
    templates: rows,
    usedHash: member ? 'missing' : 'used'
  }))
  const rosters = requests.map(() => new Set(['hero']))
  const run = () => selectTemplates(requests, [['hero']], rosters)
  const expected = run()
  expect(expected[0]).toEqual({ usedTemplate: used, bestFieldable: used })
  expect(expected[1]).toEqual({ usedTemplate: undefined, bestFieldable: other })
  const batch = vi.fn(() =>
    Uint32Array.from(requests.flatMap((_, i) => (i ? [0, 1] : [2, 2])))
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    officer_choices: batch
  })
  try {
    expect(selectTemplates(requests.slice(0, 1), [['hero']], rosters)).toEqual(
      expected.slice(0, 1)
    )
    expect(batch).not.toHaveBeenCalled()
    expect(run()).toEqual(expected)
    expect(batch).toHaveBeenCalledTimes(1)
    batch.mockReturnValue(Uint32Array.of(1))
    expect(run()).toEqual(expected)
    batch.mockImplementation(() => {
      throw new Error('trap')
    })
    expect(run()).toEqual(expected)
  } finally {
    registerWasmSolver(null)
  }
})
