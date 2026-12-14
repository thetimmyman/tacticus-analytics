import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAvailablePlayers } from '@/app/components/playerstats/hooks/data-fetchers/fetchAvailablePlayers'

vi.mock('@tacticus/app-core/performance-monitor', () => ({ logQuery: vi.fn() }))

type BattleRow = {
  Guild: string
  userId: string | null
  displayName: string | null
  rarity: string | null
  damageDealt: number | null
}

function search(
  guilds: string[],
  interrupted = false,
  namesake = false,
  pageSize = 3
) {
  const offsets: number[] = []
  const pages: BattleRow[] = guilds.map((Guild, index) => ({
    Guild,
    userId: index === 0 ? 'absent' : 'account',
    displayName: index === 0 ? 'First' : 'Active',
    rarity: 'Legendary',
    damageDealt: 1000
  }))
  function from(table: string) {
    const predicates: Array<(row: BattleRow) => boolean> = []
    const read = (start: number) => {
      offsets.push(start)
      const matching = pages.filter((row) =>
        predicates.every((predicate) => predicate(row))
      )
      return interrupted && start > 0
        ? { error: { message: 'Failed to read page' }, data: null }
        : {
            data: matching.slice(start, start + pageSize),
            count: matching.length,
            error: null
          }
    }
    return {
      select() {
        return this
      },
      in(column: string, values: unknown[]) {
        if (table === 'EOT_GR_data') {
          predicates.push((row) =>
            values.includes(row[column as keyof BattleRow])
          )
        }
        return this
      },
      gt(column: string, threshold: number) {
        if (table === 'EOT_GR_data') {
          predicates.push((row) => {
            const value = row[column as keyof BattleRow]
            return typeof value === 'number' && value > threshold
          })
        }
        return this
      },
      order() {
        return this
      },
      eq(key: string) {
        if (key === 'enabled')
          return {
            data: [
              { guild_code: 'A', display_name: 'Coast' },
              { guild_code: 'B', display_name: 'River' }
            ]
          }
        if (table === 'player_mapping')
          return {
            data: [
              { display_name: 'Active', guild_code: 'B', player_id: 'account' },
              ...(namesake
                ? [
                    {
                      display_name: 'Active',
                      guild_code: 'A',
                      player_id: 'other-account'
                    }
                  ]
                : [])
            ]
          }
        return this
      },
      range: read,
      limit: () => read(0)
    }
  }
  const run = () =>
    fetchAvailablePlayers({
      season: '3',
      guild: 'A',
      supabase: { from } as unknown as SupabaseClient,
      userRole: 'leader',
      userDisplayName: 'Active',
      clusterCode: 'sample',
      isRestricted: false
    })
  return { run, offsets, pages }
}

it('selects the guild with the most hits across the entire season and includes former members', async () => {
  const source = search(['A', 'A', 'B', 'B', 'B', 'A'])
  expect(await source.run()).toEqual({
    players: ['Active', 'First'],
    guildMap: { Active: 'B', First: 'A' }
  })
  expect(source.offsets).toEqual([0, 3])
})

it('breaks a tie using the most recent hit', async () => {
  const result = await search(['B', 'A', 'A', 'B', 'B']).run()
  expect(result.guildMap.Active).toBe('B')
})

it('falls back to the roster if the last part of a season cannot be read', async () => {
  expect(await search(['A', 'A', 'A', 'B', 'B', 'B'], true).run()).toEqual({
    players: ['Active'],
    guildMap: { Active: 'B' }
  })
})

it('shows both guilds only for a duplicate display name', async () => {
  const result = await search(['A', 'B', 'B'], false, true).run()
  expect(result.players).toEqual(['Active · Coast', 'Active · River', 'First'])
  expect(result.choices?.['Active · Coast']).toEqual({
    player: 'Active',
    guild: 'A'
  })
  expect(result.choices?.['Active · River']).toEqual({
    player: 'Active',
    guild: 'B'
  })
})

it('does not stop at a 5000-row boundary', async () => {
  const source = search(
    [
      'B',
      ...Array.from({ length: 2500 }, () => 'B'),
      ...Array.from({ length: 2501 }, () => 'A')
    ],
    false,
    false,
    5000
  )
  expect((await source.run()).guildMap.Active).toBe('A')
  expect(source.offsets).toEqual([0, 5000])
})

it('looks up a current member by the name used in a previous guild', async () => {
  const directory = search(['B', 'A', 'A', 'B', 'A'])
  directory.pages[1]!.displayName = 'North'
  directory.pages[2]!.displayName = 'North'
  directory.pages[4]!.displayName = 'South'
  const result = await directory.run()
  expect(result.guildMap.Active).toBe('A')
  expect(result.seasonNames).toEqual({ Active: 'South' })
  expect(result.players).toEqual(['Active', 'First', 'North', 'South'])
})

it('keeps roster identity for same-guild renames and ambiguous old names', async () => {
  const local = search(['A', 'B'])
  local.pages[1]!.displayName = 'Early'
  const other = search(['A', 'A'])
  other.pages[1]!.displayName = 'First'
  for (const source of [local, other]) {
    const list = await source.run()
    expect(list.guildMap.Active).toBe('B')
    expect(list.seasonNames).toBeUndefined()
  }
})

it('keeps a partial name history out of the picker', async () => {
  const source = search(['A', 'A', 'A', 'A'], true)
  source.pages[1]!.displayName = 'Past'
  expect(await source.run()).toEqual({
    players: ['Active'],
    guildMap: { Active: 'B' }
  })
})

it('prefers a unique roster match over an unrelated former member with that name', async () => {
  const directory = search(['B', 'A'])
  directory.pages[0]!.displayName = 'Active'
  directory.pages[1]!.displayName = 'Previous'
  const result = await directory.run()
  expect(result.players).toEqual(['Active', 'Previous'])
  expect(result.guildMap.Active).toBe('A')
  expect(result.seasonNames?.Active).toBe('Previous')
})

it('checks every guild where the earlier name appeared before using it', async () => {
  const directory = search(['B', 'A'])
  directory.pages[1]!.displayName = 'First'
  const separate = await directory.run()
  expect(separate.seasonNames?.Active).toBe('First')
  expect(separate.choices?.['First · River']).toEqual({
    player: 'First',
    guild: 'B'
  })
  const overlap = search(['B', 'A', 'A', 'B'])
  for (const row of overlap.pages) row.displayName = 'First'
  overlap.pages[2]!.userId = 'absent'
  overlap.pages[3]!.userId = 'absent'
  const shared = await overlap.run()
  expect(shared.guildMap.Active).toBe('B')
  expect(shared.seasonNames).toBeUndefined()
})

it('does not infer the owner of a shared current roster name', async () => {
  const directory = search(['B', 'A'], false, true)
  directory.pages[1]!.displayName = 'Previous'
  const result = await directory.run()
  expect(result.seasonNames).toBeUndefined()
  expect(result.choices?.['Active · River']?.guild).toBe('B')
})

it('rejects a historical alias when another account used the name on a lower-rarity boss', async () => {
  for (const rarity of ['Rare', 'Epic']) {
    const directory = search(['A', 'A'])
    directory.pages[0]!.rarity = rarity
    directory.pages[1]!.displayName = 'First'
    const result = await directory.run()
    expect(result.guildMap.Active).toBe('B')
    expect(result.seasonNames).toBeUndefined()
  }
})

it('rejects a historical alias when another account used the name on a zero-damage crash', async () => {
  const directory = search(['A', 'A'])
  directory.pages[0]!.damageDealt = 0
  directory.pages[1]!.displayName = 'First'
  const result = await directory.run()
  expect(result.guildMap.Active).toBe('B')
  expect(result.seasonNames).toBeUndefined()
})

it('rejects a historical alias when any matching battle row has a null or blank userId', async () => {
  for (const blankUserId of [null, '', '   ']) {
    const directory = search(['A', 'A'])
    directory.pages[0]!.userId = blankUserId
    directory.pages[1]!.displayName = 'First'
    const result = await directory.run()
    expect(result.guildMap.Active).toBe('B')
    expect(result.seasonNames).toBeUndefined()
  }

  const lowerRarityBlank = search(['A', 'A'])
  lowerRarityBlank.pages[0] = {
    Guild: 'A',
    userId: null,
    displayName: 'First',
    rarity: 'Rare',
    damageDealt: 0
  }
  lowerRarityBlank.pages[1]!.displayName = 'First'
  const lowerResult = await lowerRarityBlank.run()
  expect(lowerResult.guildMap.Active).toBe('B')
  expect(lowerResult.seasonNames).toBeUndefined()
})

it('keeps valid aliases and qualifying primary-guild counts unaffected by same-account lower-rarity or zero-damage hits', async () => {
  const validAlias = search(['B', 'A', 'A', 'A'])
  validAlias.pages[0]!.rarity = 'Rare'
  validAlias.pages[1] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Rare',
    damageDealt: 400
  }
  validAlias.pages[2] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Legendary',
    damageDealt: 0
  }
  validAlias.pages[3] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Mythic',
    damageDealt: 2500
  }
  const aliasResult = await validAlias.run()
  expect(aliasResult.players).toEqual(['Active', 'Previous'])
  expect(aliasResult.guildMap.Active).toBe('A')
  expect(aliasResult.seasonNames).toEqual({ Active: 'Previous' })

  const primaryGuild = search(['B', 'A', 'A', 'A', 'A', 'B', 'A'])
  primaryGuild.pages[1] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Rare',
    damageDealt: 500
  }
  primaryGuild.pages[2] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Epic',
    damageDealt: 700
  }
  primaryGuild.pages[3] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Legendary',
    damageDealt: 0
  }
  primaryGuild.pages[4] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Legendary',
    damageDealt: 1200
  }
  primaryGuild.pages[6] = {
    Guild: 'A',
    userId: 'account',
    displayName: 'Previous',
    rarity: 'Legendary',
    damageDealt: 0
  }
  const guildResult = await primaryGuild.run()
  expect(guildResult.guildMap.Active).toBe('B')
  expect(guildResult.seasonNames).toBeUndefined()
})
