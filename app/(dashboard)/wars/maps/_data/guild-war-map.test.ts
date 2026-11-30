import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { boardThumbnailUrl } from './guild-war-map'

// Every board a live guild war can deal must have map art. The server deals
// boards that appear only in `guildWar.boardsToInclude` (the client's asset
// preload list), not just the season `mapPool`s, so both are read here. When
// this fails after a GlobalConfig update, a new board has arrived: regenerate
// the guild-war map assets from the current production build and commit the
// new thumbnail and index entry.

const INTERNAL_SEASON_SUFFIXES = ['_staging', '_ci2', '_fast']

interface GuildWarConfig {
  boardsToInclude?: string[]
  guildWarSeasonConfigs?: Record<string, { mapPool?: { boardId: string }[] }>
}

function guildWarFrom(relPath: string): GuildWarConfig {
  const raw = JSON.parse(readFileSync(join(process.cwd(), relPath), 'utf8'))
  return raw.guildWar ?? {}
}

function dealableBoards(config: GuildWarConfig): string[] {
  const ids = new Set(config.boardsToInclude ?? [])
  for (const [name, season] of Object.entries(
    config.guildWarSeasonConfigs ?? {}
  )) {
    if (INTERNAL_SEASON_SUFFIXES.some((s) => name.endsWith(s))) continue
    for (const entry of season.mapPool ?? []) ids.add(entry.boardId)
  }
  return [...ids].sort()
}

describe('guild war board art coverage', () => {
  it('has a thumbnail for every board the GlobalConfig can deal', () => {
    const config = guildWarFrom('data/loki-api/GlobalConfig.json')
    const missing = dealableBoards(config).filter(
      (boardId) => boardThumbnailUrl(boardId) === null
    )
    expect(missing).toEqual([])
  })

  it('serves art for boards dealt outside the published season pools', () => {
    expect(boardThumbnailUrl('C1_18')).toBe(
      '/images/game-assets/guild-war/boards/C1_18.webp'
    )
    expect(boardThumbnailUrl('LE1_21')).toBe(
      '/images/game-assets/guild-war/boards/LE1_21.webp'
    )
  })
})
