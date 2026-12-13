import { describe, it, expect, vi } from 'vitest'
import Analysis from '@/app/(dashboard)/wars/analyze/page'
import Attackers from '@/app/(dashboard)/wars/performance/attackers/page'
import Defenders from '@/app/(dashboard)/wars/performance/defenders/page'
import Performance from '@/app/(dashboard)/wars/performance/page'
import Lineups from '@/app/(dashboard)/wars/lineups/page'
import Cores from '@/app/(dashboard)/wars/cores/page'

const jump = vi.hoisted(() =>
  vi.fn((to: string) => {
    throw new Error(to)
  })
)
vi.mock('next/navigation', () => ({ redirect: jump }))
describe('War report redirects', () => {
  it.each([
    [Analysis, 'analyze/team'],
    [Attackers, 'lineups/attackers'],
    [Defenders, 'lineups/defenders'],
    [Performance, 'lineups/attackers'],
    [Lineups, 'lineups/offense'],
    [Cores, 'cores/offense']
  ] as const)(
    'retains both season and repeated filters for each destination %#',
    async (page, where) => {
      const searchParams = Promise.resolve({
        season: '112',
        warSeason: '34',
        example: ['one', 'two'],
        other: undefined
      })
      await expect(async () => page({ searchParams })).rejects.toThrow(
        '/wars/' + where + '?season=112&warSeason=34&example=one&example=two'
      )
    }
  )
})
