import { describe, expect, it } from 'vitest'
import type { GuildSnapshot } from '@tacticus/app-core/database-extensions'
import {
  normalizeTopBossHits,
  transformGuildSnapshot
} from '@/app/(public)/explore/utils'
import {
  encounters,
  filterPublicGuilds,
  pageForSize,
  selectedGuilds,
  orderGuilds,
  displayDamage
} from '@/app/(public)/explore/explore-model'

const guild = (code: string, rank: number | null = 1) =>
  transformGuildSnapshot({
    guild_code: code,
    guild_tag: 'TAG' + code,
    guild_name: 'Guild ' + code,
    rank,
    cluster_code: 'CA',
    cluster_name: 'Northern Group',
    active_players: 13,
    season: 115
  } as GuildSnapshot)
const hit = {
  boss: 'Sample boss',
  player: 'Test Pilot',
  rarity: 'Mythic',
  set: 2,
  encounterId: 0,
  damage: 500,
  tier: 7
}
describe('public directory', () => {
  it('keeps the public tag and never substitutes the current time for a missing date', () => {
    const row = guild('A')
    expect(row.guild_tag).toBe('TAGA')
    expect(row.last_updated).toBe('')
  })
  it('supports tags, bracketed tags, cluster codes and padded guild names without matching opaque identifiers', () => {
    const rows = [guild('A'), guild('B')]
    expect(filterPublicGuilds(rows, 'all', '  [tagb] ')).toEqual([rows[1]])
    expect(filterPublicGuilds(rows, 'all', 'ca')).toHaveLength(2)
    expect(filterPublicGuilds(rows, 'CA', '  guILd a ')).toEqual([rows[0]])
    expect(filterPublicGuilds(rows, 'all', '   ')).toEqual(rows)
    expect(
      filterPublicGuilds(
        [{ ...guild('C'), guild_code: '00000000-0000-0000-0000-000000000000' }],
        'all',
        '000000'
      )
    ).toEqual([])
  })
  it('keeps unranked guilds last and breaks rank ties by name', () => {
    const rows = [guild('B', null), guild('C'), guild('A'), guild('D', null)]
    expect(orderGuilds(rows, 'ranking').map((g) => g.guild_code)).toEqual([
      'A',
      'C',
      'B',
      'D'
    ])
    expect(rows[0]?.guild_code).toBe('B')
  })
  it('keeps the first visible record in range on resize', () => {
    expect(pageForSize(3, 20, 50)).toBe(1)
    expect(pageForSize(3, 20, 10)).toBe(5)
  })
  it('drops removed comparisons and uses current data even across rank changes', () => {
    const rows = [guild('D'), guild('F', 3), guild('E')]
    expect(selectedGuilds(['F', 'C', 'D'], rows)).toEqual([rows[1], rows[0]])
  })
  it('marks estimates and separates zero from unknown', () => {
    expect(displayDamage(0, false)).toBe('0')
    expect(displayDamage(null, true)).toBe('—')
    expect(displayDamage(34000, true)).toMatch(/^~/)
  })
  it('keeps every tier and separates encounters even if they have the same boss', () => {
    const rows = normalizeTopBossHits([
      hit,
      { ...hit, tier: 9, damage: 820 },
      { ...hit, encounterId: 1 },
      { ...hit, set: 3 },
      { ...hit, boss: 'New example' }
    ])
    const groups = encounters(rows, ['Mythic'])
    expect(groups).toHaveLength(4)
    expect(
      groups.find((group) => group.hits.length === 2)?.hits.map((h) => h.tier)
    ).toEqual([9, 7])
    expect(encounters(rows, ['Epic'])).toEqual([])
  })
  it('does not turn missing data into a guessed stage or a main boss', () => {
    const [row] = normalizeTopBossHits([{ boss: 'Sample boss', damage: 132 }])
    expect(row).toMatchObject({
      set: null,
      encounterId: null,
      rarity: 'Unknown'
    })
  })
})
