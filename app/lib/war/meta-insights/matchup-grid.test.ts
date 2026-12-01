import { describe, expect, it } from 'vitest'
import {
  LOW_SAMPLE_BATTLES,
  attackRow,
  cellKey,
  matchupGrid
} from './matchup-grid'
import type { MetaInsightsSnapshot } from './meta-insights'

/** Synthetic counts; not real battle data. */
const snapshot: MetaInsightsSnapshot = {
  version: 2,
  generatedAt: '2026-11-30T00:00:00Z',
  seasons: [26],
  battles: 0,
  attackMow: {},
  defenceMow: {},
  levelHolds: {},
  matchups: {
    Mech: { CRIMJ: [120, 200], GSC: [180, 300], Orks: [40, 70] },
    GSC: { CRIMJ: [190, 200], GSC: [90, 100] },
    Orks: { CRIMJ: [50, 80] }
  }
}

describe('matchupGrid', () => {
  it('ranks attack and defence types by battles, ties by name', () => {
    const grid = matchupGrid(snapshot, { size: 2 })
    expect(grid.attacks.map((a) => a.type)).toEqual(['Mech', 'GSC'])
    expect(grid.defences.map((d) => d.type)).toEqual(['CRIMJ', 'GSC'])
    const tied = matchupGrid(
      { ...snapshot, matchups: { B: { X: [5, 100] }, A: { X: [5, 100] } } },
      { size: 5 }
    )
    expect(tied.attacks.map((a) => a.type)).toEqual(['A', 'B'])
  })

  it('reports attacker clear rate and defender hold rate per axis', () => {
    const grid = matchupGrid(snapshot, { size: 3 })
    expect(grid.attacks[0]).toMatchObject({
      type: 'Mech',
      battles: 570,
      rate: 340 / 570
    })
    const crimj = grid.defences.find((d) => d.type === 'CRIMJ')
    expect(crimj?.rate).toBeCloseTo(1 - 360 / 480)
  })

  it('averages only the cells in the grid', () => {
    const grid = matchupGrid(snapshot, { size: 2 })
    // Mech and GSC into CRIMJ and GSC: 120+180+190+90 clears in 200+300+200+100.
    expect(grid.battles).toBe(800)
    expect(grid.average).toBeCloseTo(580 / 800)
  })

  it('keeps thin cells, marks them low sample and does not rank them', () => {
    const grid = matchupGrid(snapshot, { size: 3 })
    const thin = grid.cells.get(cellKey('Orks', 'CRIMJ'))
    expect(thin).toMatchObject({ battles: 80, lowSample: true })
    expect(LOW_SAMPLE_BATTLES).toBe(100)
    expect(grid.cells.get(cellKey('GSC', 'GSC'))?.lowSample).toBe(false)
    expect(grid.cells.has(cellKey('Orks', 'GSC'))).toBe(false)
    expect(grid.bestAttack.get('CRIMJ')).toBe('GSC')
    expect(grid.bestAttack.has('Orks')).toBe(false)
  })

  it('picks the best attack by confidence, not by a lucky small sample', () => {
    const lucky: MetaInsightsSnapshot = {
      ...snapshot,
      matchups: { A: { D: [109, 110] }, B: { D: [985, 1000] } }
    }
    const grid = matchupGrid(lucky, { size: 2 })
    expect(grid.bestAttack.get('D')).toBe('B')
  })

  it('returns an empty grid for an empty snapshot', () => {
    const grid = matchupGrid({ ...snapshot, matchups: {} }, { size: 8 })
    expect(grid.attacks).toEqual([])
    expect(grid.defences).toEqual([])
    expect(grid.cells.size).toBe(0)
    expect(grid.average).toBeNull()
    expect(grid.battles).toBe(0)
  })

  it('ignores cells with no battles instead of showing a zero rate', () => {
    const grid = matchupGrid(
      { ...snapshot, matchups: { A: { D: [0, 0], E: [5, 100] } } },
      { size: 5 }
    )
    expect(grid.cells.has(cellKey('A', 'D'))).toBe(false)
    expect(grid.defences.map((d) => d.type)).toEqual(['E'])
  })
})

describe('attackRow', () => {
  it('lists every defence column, with null where the pair has no data', () => {
    const grid = matchupGrid(snapshot, { size: 3 })
    const row = attackRow(grid, 'Orks')
    expect(row.map((r) => r.defence.type)).toEqual(['CRIMJ', 'GSC', 'Orks'])
    expect(row.map((r) => r.cell?.battles ?? null)).toEqual([80, null, null])
  })

  it('is empty for an attack type outside the grid', () => {
    expect(attackRow(matchupGrid(snapshot, { size: 2 }), 'Nope')).toEqual([])
  })
})
