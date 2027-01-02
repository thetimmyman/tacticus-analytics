import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mergeNewerSeasonLineups,
  readMountedSeasonLineups,
  type SeasonLineupEntry
} from '@/app/lib/loki/season-configs'

const lineup = (season: number, capturedAt: string, bossType = 'Magnus') =>
  ({
    season,
    configId: 'guild_boss_season_config_1',
    configVersion: 'synthetic',
    capturedAt,
    encounters: [
      {
        rarityIndex: 5,
        set: 2,
        encounterIndex: 0,
        encounterType: 'Boss',
        bossType,
        unitId: null,
        boardId: 'GB_Magnus_02'
      }
    ]
  }) satisfies SeasonLineupEntry

describe('mounted season lineups', () => {
  let directory: string
  const mount = (body: string) =>
    writeFileSync(
      path.join(directory, 'season-lineups.json.gz'),
      gzipSync(body)
    )
  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'lineups-'))
  })
  afterEach(() => {
    rmSync(directory, { recursive: true })
    vi.restoreAllMocks()
  })

  it('reads the seasons and drops incomplete ones', () => {
    const good = lineup(111, '2026-10-04T00:00:00.000Z')
    mount(
      JSON.stringify({
        seasons: {
          '111': good,
          '112': { ...good, season: 112, encounters: [] },
          '113': { ...good, season: 113, capturedAt: 'unknown' },
          '114': null
        }
      })
    )
    expect(readMountedSeasonLineups(directory)).toEqual([good])
  })

  it('is optional, and a broken file changes nothing', () => {
    expect(readMountedSeasonLineups('')).toEqual([])
    expect(readMountedSeasonLineups(directory)).toEqual([])
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mount('{"seasons":')
    expect(readMountedSeasonLineups(directory)).toEqual([])
    expect(warn).toHaveBeenCalledOnce()
  })

  it('replaces a season only with a newer capture', () => {
    const seasons = {
      '110': lineup(110, '2026-09-25T00:00:00.000Z', 'Old'),
      '111': lineup(111, '2026-09-25T00:00:00.000Z', 'Current')
    }
    mergeNewerSeasonLineups(seasons, [
      lineup(110, '2026-10-04T00:00:00.000Z', 'Newer'),
      lineup(111, '2026-09-25T00:00:00.000Z', 'SameAge'),
      lineup(112, '2026-01-01T00:00:00.000Z', 'Added')
    ])
    expect(
      Object.values(seasons).map(({ encounters }) => encounters[0]!.bossType)
    ).toEqual(['Newer', 'Current', 'Added'])
  })
})
