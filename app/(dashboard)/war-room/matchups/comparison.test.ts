import { describe, it, expect } from 'vitest'
import { matchupGrid } from '@/app/lib/war/meta-insights/matchup-grid'
import { TEST_SNAPSHOT } from '@/app/lib/war/meta-insights/meta-insights.fixture'
import {
  chooseMatch,
  initialSize,
  movePair,
  pointDifference,
  matchupUrl,
  matchupTone
} from './comparison'

const grid = matchupGrid(
  {
    ...TEST_SNAPSHOT,
    matchups: {
      Mech: { GSC: [725, 1000], CRIMJ: [0, 150] },
      GSC: { GSC: [96, 100], Orks: [63, 90] },
      Orks: { CRIMJ: [54, 100], Orks: [74, 82] }
    }
  },
  { size: 8 }
)
describe('Matchup selections', () => {
  it('starts on the most common defense and highest qualified attack, preserving explicit pairs including gaps', () => {
    expect(chooseMatch(grid)).toEqual({ attack: 'GSC', defense: 'GSC' })
    expect(chooseMatch(grid, { defense: 'CRIMJ' })).toEqual({
      attack: 'Orks',
      defense: 'CRIMJ'
    })
    expect(chooseMatch(grid, { defense: 'CRIMJ', attack: 'Mech' })).toEqual({
      attack: 'Mech',
      defense: 'CRIMJ'
    })
    expect(chooseMatch(grid, { defense: 'CRIMJ', attack: 'GSC' })).toEqual({
      attack: 'GSC',
      defense: 'CRIMJ'
    })
    expect(chooseMatch(grid, { defense: 'Orks' })).toEqual({
      attack: 'GSC',
      defense: 'Orks'
    })
  })
  it('recovers when the selected types are outside the current report', () => {
    expect(chooseMatch(grid, { defense: 'old', attack: 'gone' })).toEqual(
      chooseMatch(grid)
    )
    expect(
      chooseMatch(matchupGrid({ ...TEST_SNAPSHOT, matchups: {} }, { size: 6 }))
    ).toBeNull()
  })
  it('includes a specified less frequent defense even when it falls outside the default eight', () => {
    const many = matchupGrid(
      {
        ...TEST_SNAPSHOT,
        matchups: {
          Mech: Object.fromEntries(
            Array.from({ length: 10 }, (_, i) => [
              'Example ' + i,
              [15, 200 - i]
            ])
          )
        }
      },
      { size: Infinity }
    )
    expect(initialSize(many, 'Example 9')).toBe('all')
    expect(initialSize(many, 'Example 7')).toBe('8')
    expect(initialSize(many, 'absent')).toBe('8')
  })
  it('moves across columns and rows with the keyboard, stopping at the edges', () => {
    const first = { attack: 'Mech', defense: 'GSC' }
    expect(movePair(grid, first, 'ArrowRight')).toEqual({
      ...first,
      defense: 'CRIMJ'
    })
    expect(movePair(grid, first, 'ArrowDown')).toEqual({
      ...first,
      attack: 'GSC'
    })
    expect(movePair(grid, first, 'ArrowLeft')).toEqual(first)
    expect(movePair(grid, first, 'ArrowUp')).toEqual(first)
    expect(movePair(grid, first, 'End')).toEqual({ ...first, defense: 'Orks' })
    expect(movePair(grid, { attack: 'GSC', defense: 'Orks' }, 'Home')).toEqual({
      attack: 'GSC',
      defense: 'GSC'
    })
    expect(movePair(grid, first, 'Tab')).toBeNull()
  })
  it('marks the exact five point boundary and avoids a signed zero', () => {
    expect(matchupTone(0.75, 0.7)).toBe('above')
    expect(matchupTone(0.7, 0.75)).toBe('below')
    expect(matchupTone(0.65, 0.7)).toBe('below')
    expect(matchupTone(0.701, 0.7)).toBe('even')
    expect(pointDifference(0.74999, 0.75)).toBe('0 pp')
    expect(pointDifference(0.45, 0.6)).toBe('−15 pp')
    expect(pointDifference(0.762, 0.6)).toBe('+16.2 pp')
  })
  it('carries a defense and raid season as separate URL parameters', () => {
    for (const dest of ['teams', 'grid'] as const) {
      const url = new URL(
        matchupUrl(dest, '112', 'Kharn / Howl'),
        'https://example.com'
      )
      expect(url.pathname).toBe(
        dest === 'teams' ? '/war-room' : '/war-room/matchups'
      )
      expect(url.searchParams.get('season')).toBe('112')
      expect(url.searchParams.get('defense')).toBe('Kharn / Howl')
      expect(url.searchParams.get('view')).toBe(
        dest === 'teams' ? 'matchups' : null
      )
    }
    expect(matchupUrl('grid', null)).toBe('/war-room/matchups')
  })
})
