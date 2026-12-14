import { describe, it, expect } from 'vitest'
import {
  normalizeMetaAnalysisRows,
  guildEncounters,
  compareGuildUnits,
  matchGuildEncounters
} from '@/app/(dashboard)/meta-atlas/utils/guild-results'

const row = {
  bossname: 'Example-Boss',
  encounterindex: 0,
  avgdamage: 800,
  maxdamage: 1000,
  battlecount: 5,
  winrate: 20,
  consistency: 25,
  categories: ['Example category'],
  teamcomposition: {
    heroDetails: JSON.stringify([{ unitId: 'vanguard' }, { unitId: 'scout' }]),
    machineOfWarDetails: JSON.stringify({ unitId: 'engine' })
  }
}
const other = {
  ...row,
  teamcomposition: {
    heroDetails: JSON.stringify([{ unitId: 'scout' }, { unitId: 'support' }]),
    machineOfWarDetails: JSON.stringify({ unitId: 'engine' })
  },
  avgdamage: 900,
  maxdamage: 980,
  battlecount: 10,
  winrate: 0,
  consistency: 120
}
const names = new Map([
  [
    'vanguard',
    { display_name: 'First Unit', unit_id: 'vanguard', web_icon_url: null }
  ]
])
const entries = normalizeMetaAnalysisRows([
  row,
  other,
  { ...row, encounterindex: 2 },
  { ...other, avgdamage: 800, maxdamage: 980, consistency: null }
])

describe('guild lineup results', () => {
  it('keeps raw boss names, separates encounters and uses competition ranks', () => {
    const [main, prime] = guildEncounters(entries, names, 'avgDamage')
    expect(main?.bossName).toBe('Example-Boss')
    expect(main?.encounterIndex).toBe(0)
    expect(prime?.encounterIndex).toBe(2)
    expect(main?.rows.map((r) => r.rank)).toEqual([1, 2, 2])
    expect(prime?.rows.map((r) => r.rank)).toEqual([1])
  })
  it('puts low variation first, leaves missing values last and respects real zeroes', () => {
    const groups = guildEncounters(entries, names, 'consistency')
    expect(groups[0]?.rows.map((r) => [r.rank, r.consistency])).toEqual([
      [1, 25],
      [2, 120],
      [null, null]
    ])
    expect(groups[0]?.rows[1]?.winRate).toBe(0)
    expect(groups[0]?.rows[1]?.avgDamage).toBe(900)
    expect(
      guildEncounters(entries, names, 'maxDamage')[0]?.rows[0]?.avgDamage
    ).toBe(800)
    expect(
      guildEncounters(entries, names, 'battleCount')[0]?.rows.map((r) => r.rank)
    ).toEqual([1, 1, 3])
  })
  it('matches display names, categories and machines locally while preserving roots and ranks', () => {
    const groups = guildEncounters(entries, names, 'avgDamage')
    const main = groups[0]!
    expect(
      matchGuildEncounters(groups, main.id, '  FIRST UNIT ')[0]?.rows.map(
        (r) => r.rank
      )
    ).toEqual([2])
    expect(matchGuildEncounters(groups, 'all', 'engine')).toHaveLength(2)
    expect(
      matchGuildEncounters(groups, 'all', 'example category')
    ).toHaveLength(2)
    expect(matchGuildEncounters(groups, 'all', 'prime 2')).toHaveLength(1)
    expect(matchGuildEncounters(groups, 'all', 'unrelated')).toHaveLength(0)
    expect(main.rows).toHaveLength(3)
  })
  it('compares named heroes and machines separately from the order in storage', () => {
    const [a, b] = guildEncounters(entries, names, 'avgDamage')[0]!.rows
    expect(compareGuildUnits(a!, b!)).toEqual({
      shared: ['scout', 'engine'],
      onlyA: ['support'],
      onlyB: ['First Unit']
    })
  })
  it('keeps missing team details and damage unmeasured', () => {
    const [empty] = normalizeMetaAnalysisRows([
      { bossname: 'Example', teamcomposition: null }
    ])
    expect(empty).toMatchObject({
      avgDamage: null,
      maxDamage: null,
      battleCount: null,
      winRate: null,
      consistency: null
    })
    const fight = guildEncounters([empty!], names, 'avgDamage')[0]!
    expect(fight.rows[0]?.rank).toBeNull()
    expect(fight.rows[0]?.composition).toBe('')
    expect(compareGuildUnits(fight.rows[0]!, fight.rows[0]!)).toBeNull()
  })
})
