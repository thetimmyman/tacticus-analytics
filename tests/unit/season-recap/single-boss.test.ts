import { expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { raidReport, type RaidHit } from '@/app/components/season-recap/raid'
import {
  pagesFor,
  withNames,
  discordText,
  raidPages
} from '@/app/components/season-recap/pages'
import {
  bossBoard,
  seasonBoard
} from '@/app/components/season-recap/raid-boards'

function attack(
  name: string,
  damageDealt: number,
  patch: Partial<RaidHit> = {}
): RaidHit {
  return {
    userId: 'fixture-' + name,
    displayName: name,
    damageType: 'Battle',
    damageDealt,
    rarity: 'Mythic',
    set: 0,
    encounterId: 0,
    Name: 'BelisariusRW',
    loopIndex: 0,
    remainingHp: 100,
    maxHp: 2000,
    startedOn: null,
    completedOn: null,
    heroDetails: null,
    ...patch
  }
}

const sample = [
  attack('Quill', 100),
  attack('Quill', 100),
  attack('Reef', 160),
  attack('Dusk', 10, { remainingHp: 0 }),
  attack('Spire', 800, { encounterId: 1, Name: 'Actus' }),
  attack('Spire', 2000, { damageType: 'Bomb' }),
  attack('Dusk', 40, { loopIndex: 1 }),
  attack('Atlas', 900, { set: 1 }),
  attack('Quill', 250, { rarity: 'Epic', loopIndex: null })
]

it('combines first-pass, recurring, unfinished and unindexed fights for the season boss overview', () => {
  const raid = raidReport(sample, ['M1', 'M2'])
  const page = raidPages(
    seasonBoard('Starforge', '42', raid),
    raid,
    'bosses'
  )[0]!
  expect(page.kind).toBe('overall')
  expect(page.board.stats.map((s) => s.value)).toEqual(['8', '7', '1', '2,360'])
  if (page.kind !== 'overall') throw Error('Missing overview')
  expect(
    page.sets.map((s) => [s.level, s.main, s.side, s.damage, s.median])
  ).toEqual([
    ['M2', 1, 0, 900, 900],
    ['M1', 5, 1, 1210, 100],
    ['E1', 1, 0, 250, 250]
  ])
  expect(discordText(page)).toMatch(/E1 Belisarius Cawl/)
  expect(discordText(page)).not.toContain('Loop 1')
  const first = raidReport([sample.at(-1)!], [])
  const firstPage = raidPages(
    seasonBoard('Starforge', '42', first),
    first,
    'bosses'
  )[0]!
  expect(discordText(firstPage)).toContain('E1')
})

it('scopes every field to the individual boss, preserving all tokens and ranking by its own comparison', () => {
  const report = raidReport(
    sample,
    ['M1', 'M2'],
    [{ playerId: 'fixture-Quill', avg_vs_guild: 100, total_battles: 2 }]
  )
  const boss = report.bosses.find((b) => b.key === 'M1:0')!
  const whole = bossBoard('Starforge', '42', boss)
  expect(whole.title).toBe('Belisarius Cawl')
  expect(whole.stats.map((s) => s.value)).toEqual(['5', '410', '100', '3'])
  expect(whole.rows.map((row) => [row.name, row.relative])).toEqual([
    ['Reef', 60],
    ['Quill', 0],
    ['Dusk', -60]
  ])
  expect(whole.rows[2]?.values).toEqual(['2', '1', '40', '40', '50'])
  expect(whole.focus?.sides).toEqual([{ name: 'Actus', tokens: 1 }])
  const selected = bossBoard('Starforge', '42', boss, 1)
  expect(selected.stats.map((s) => s.value)).toEqual(['4', '370', '120', '3'])
  expect(selected.rows[0]?.relative).toBeCloseTo(100 / 3)
  expect(selected.rows.at(-1)).toMatchObject({ name: 'Dusk', relative: null })
  const msg = discordText(pagesFor(withNames(selected, true))[0]!)
  expect(msg).toContain('Belisarius Cawl')
  expect(msg).toMatch(/M1.*Loop 1/)
  expect(msg).toContain('Actus')
  expect(msg).toContain('+33.3%')
  expect(msg).not.toMatch(/Quill|Reef|Dusk|Spire|Atlas|fixture-/)
  expect(msg.length).toBeLessThanOrEqual(2000)
  const last = bossBoard('Starforge', '42', boss, 2)
  expect(last.rows.map((r) => r.name)).toEqual(['Dusk'])
  expect(last.focus?.sides).toEqual([])
  expect(last.period).toContain('Partial')
  expect(() => bossBoard('Starforge', '42', boss, 17)).toThrow()
})

it('offers side bosses separately, splits repeated names by tier and reaches first-pass-only battles', () => {
  const raid = raidReport(sample, ['M1', 'M2'])
  expect(raid.bosses.map((b) => b.key)).toEqual([
    'M2:0',
    'M1:0',
    'M1:1',
    'E1:0'
  ])
  const side = bossBoard('Starforge', '42', raid.bosses[2]!)
  expect(side.title).toBe('Actus')
  expect(side.period).toContain('Side 1')
  expect(side.stats.map((s) => s.value)).toEqual(['1', '800', '800', '1'])
  expect(side.rows.map((row) => row.name)).toEqual(['Spire'])
  const first = raidReport([sample.at(-1)!], [])
  expect(first.loops).toHaveLength(0)
  expect(first.bosses[0]?.loops).toEqual([])
  expect(
    bossBoard('Starforge', '42', first.bosses[0]!).rows[0]?.values.at(-1)
  ).toBe('250')
})

it('uses the qualifying finish rule and has no fabricated baseline for sweep-only or bomb-only encounters', () => {
  const rows = [
    attack('Quartz', 100),
    attack('Quartz', 150, { remainingHp: 0 }),
    attack('Onyx', 10, { remainingHp: 0 })
  ]
  const model = (hits: RaidHit[]) =>
    bossBoard('Starforge', '42', raidReport(hits, []).bosses[0]!)
  expect(model(rows).rows[0]).toMatchObject({
    relative: 25,
    values: ['2', '2', '125', '150', '250']
  })
  const only = model(rows.slice(1))
  expect(only.stats[2]?.value).toBe('—')
  expect(only.rows.every((r) => r.relative === null)).toBe(true)
  expect(
    raidReport([attack('Rune', 20, { damageType: 'Bomb' })], []).bosses
  ).toEqual([])
})

it('counts zero-damage battles as tokens without lowering the scored averages', () => {
  const data = raidReport(
    [
      attack('FixtureA', 90),
      attack('FixtureA', 0),
      attack('FixtureB', 60),
      attack('FixtureC', 0)
    ],
    ['M1']
  )
  for (const loop of [undefined, 1]) {
    const board = bossBoard('Starforge', '42', data.bosses[0]!, loop)
    expect(board.stats.map((s) => s.value)).toEqual(['4', '150', '75', '3'])
    expect(
      board.rows.map((r) => [r.values[0], r.values[1], r.values[2], r.relative])
    ).toEqual([
      ['2', '1', '90', 20],
      ['1', '1', '60', -20],
      ['1', '0', '—', null]
    ])
  }
  const empty = raidReport([attack('FixtureA', 0)], [])
  expect(bossBoard('Starforge', '42', empty.bosses[0]!).stats[2]?.value).toBe(
    '—'
  )
})

it('shows only the five highest boss sets while every battle stays in the token totals', () => {
  const ladder: [string, number][] = [
    ['Epic', 4],
    ['Legendary', 2],
    ['Legendary', 3],
    ['Legendary', 4],
    ['Mythic', 0],
    ['Mythic', 1],
    ['Mythic', 2]
  ]
  const rows = ladder.map(([rarity, set]) =>
    attack('Quill', 100, {
      rarity,
      set,
      heroDetails: JSON.stringify([{ unitId: 'heroA' }, { unitId: 'heroB' }])
    })
  )
  rows.push(
    attack('Reef', 0, { rarity: 'Legendary', set: 2 }),
    attack('Dusk', 30, { rarity: 'Mythic', set: 2, remainingHp: 0 }),
    attack('Spire', 50, {
      rarity: 'Mythic',
      set: 2,
      encounterId: 1,
      Name: 'Actus'
    })
  )
  const raid = raidReport(rows, ['L4', 'L5', 'M1', 'M2', 'M3'])
  const page = raidPages(seasonBoard('Starforge', '42', raid), raid, 'bosses')
  expect(page).toHaveLength(1)
  const overall = page[0]!
  if (overall.kind !== 'overall') throw Error('Missing overview')
  expect(overall.sets.map((s) => s.level)).toEqual([
    'M3',
    'M2',
    'M1',
    'L5',
    'L4'
  ])
  expect(overall.board.period).toBe('Season 42 · L4–M3')
  expect(overall.board.stats[0]).toEqual({ label: 'Tokens used', value: '10' })
  expect(overall.board.note).toContain('3 tokens were on sets below L4')
  expect(overall.sets[0]).toMatchObject({
    main: 2,
    side: 1,
    sides: [{ name: 'Actus', tokens: 1, median: 50 }],
    squad: ['heroA', 'heroB'],
    usage: 50
  })
  expect(discordText(overall)).not.toMatch(/E5|L3 /)
  expect(discordText(overall)).toContain('Actus × 1')
})

it('batches season and lap scoring once and falls back on corrupt results', () => {
  const rows = Array.from({ length: 512 }, () => attack('Quill', 100))
  const expected = raidReport(rows, ['M1'])
  const target = [100, 100, 512, 51200, 100, 512, 51200]
  const batch = vi.fn(() => Float64Array.of(...target, ...target))
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    recap_scores: batch
  })
  try {
    expect(raidReport(rows, ['M1'])).toEqual(expected)
    expect(batch).toHaveBeenCalledTimes(1)
    batch.mockReturnValueOnce(new Float64Array(14).fill(NaN))
    expect(raidReport(rows, ['M1'])).toEqual(expected)
    expect(batch).toHaveBeenCalledTimes(2)
    batch.mockImplementationOnce(() => {
      throw new Error('unavailable')
    })
    expect(raidReport(rows, ['M1'])).toEqual(expected)
    raidReport(rows.slice(1), ['M1'])
    expect(batch).toHaveBeenCalledTimes(3)
  } finally {
    registerWasmSolver(null)
  }
})
