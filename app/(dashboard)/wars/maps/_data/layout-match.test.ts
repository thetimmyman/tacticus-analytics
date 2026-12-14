import { describe, expect, it } from 'vitest'
import {
  getGuildWarSeason,
  guildWarSeasonIds,
  matchSeasonIds,
  seasonLabel,
  zoneEffect,
  boardsForSpawn
} from './guild-war-map'
describe('Battlefield reference', () => {
  it('shows all plausible layouts for a set of known zone types', () => {
    expect(
      matchSeasonIds([
        'Trenches1',
        'AntiAirBattery',
        'LandingPad2',
        'Trenches1'
      ]).map(seasonLabel)
    ).toEqual(['Season A', 'Season B'])
    expect(
      matchSeasonIds(['ComsStation', 'Trenches1', 'unknown']).map(seasonLabel)
    ).toEqual(['Season C', 'Season D'])
    expect(matchSeasonIds(['HQ'])).toEqual(guildWarSeasonIds)
  })
  it('does not infer a season for no usable observations or incompatible layouts', () => {
    expect(matchSeasonIds([])).toEqual([])
    expect(matchSeasonIds(['unknown'])).toEqual([])
    expect(matchSeasonIds(['AntiAirBattery', 'ComsStation'])).toEqual([])
  })
  it('keeps point values and names separate from effects', () => {
    expect(zoneEffect('EnvFlakFire_Regional')).toBe('Flak fire · Regional')
    expect(zoneEffect('EnvDefenderHealthBuff2_Global')).toBe(
      'Defender health · Global'
    )
    expect(zoneEffect(null)).toBe('None')
    expect(zoneEffect('Future_Regional')).toBe('Unknown effect')
  })
  it('filters the board pool without losing set zero or a board with no set', () => {
    const sample = [
      { boardId: 'x', spawnPointsSet: 0 },
      { boardId: 'y', spawnPointsSet: null }
    ]
    expect(boardsForSpawn(sample, 'all')).toEqual(sample)
    expect(boardsForSpawn(sample, '0')).toEqual(sample.slice(0, 1))
    expect(
      boardsForSpawn(getGuildWarSeason('guildWarSeasonC')!.mapPool, '5').map(
        (b) => b.boardId
      )
    ).toContain('C1_37')
  })
})
