import { expect, it, vi } from 'vitest'
import { loadWarRange, loadWarAttempts } from './war-range'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'

it('reads a whole historical season past the most recent 50 and all its attacks even with small server pages', async () => {
  const history = Array.from({ length: 54 }, (_, i) => ({
    war_id: 'war-' + i,
    war_season: i >= 48 ? 1 : 2
  }))
  const data = Array.from({ length: 4 }, (_, i) => ({
    id: 'hit-' + i,
    war_id: 'war-52'
  }))
  const filters = vi.fn()
  const client = {
    from: (table: string) => {
      const rows = table === 'guild_war_matches' ? history : data
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: (...args: unknown[]) => {
          filters(...args)
          return builder
        },
        order: () => builder,
        range: (from: number) =>
          Promise.resolve({
            data: rows.slice(from, from + 3),
            count: rows.length,
            error: null
          })
      }
      return builder
    }
  } as unknown as TypedSupabaseClient
  const { seasons, wars } = await loadWarRange(client, 'Starforge', 'season:1')
  expect(seasons).toEqual([2, 1])
  expect(wars).toHaveLength(6)
  const ids = wars.map((w) => w.war_id)
  const hits = await loadWarAttempts(client, 'Starforge', ids)
  expect(hits).toHaveLength(4)
  expect(filters).toHaveBeenCalledWith('war_id', ids)
})
