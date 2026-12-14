import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAvailablePlayers } from '@/app/components/playerstats/hooks/data-fetchers/fetchAvailablePlayers'

vi.mock('@tacticus/app-core/performance-monitor', () => ({ logQuery: vi.fn() }))

function search(
  guilds: string[],
  interrupted = false,
  namesake = false,
  pageSize = 3
) {
  const offsets: number[] = []
  const pages = guilds.map((Guild, index) => ({
    Guild,
    userId: index === 0 ? 'absent' : 'account',
    displayName: index === 0 ? 'First' : 'Active'
  }))
  function from(table: string) {
    const read = (start: number) => {
      offsets.push(start)
      return interrupted && start > 0
        ? { error: { message: 'Failed to read page' }, data: null }
        : {
            data: pages.slice(start, start + pageSize),
            count: pages.length,
            error: null
          }
    }
    return {
      select() {
        return this
      },
      in() {
        return this
      },
      gt() {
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
