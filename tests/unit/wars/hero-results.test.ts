import { describe, it, expect } from 'vitest'
import {
  readHeroResults,
  sortHeroes,
  average,
  heroUrl
} from '@/app/(dashboard)/wars/_components/hero-results'
const observed = {
  hero_key: 'Example Three',
  uses: 10,
  wins: 6,
  losses: 4,
  win_rate: 60,
  avg_score: '0',
  avg_kills: '0'
}
const missing = {
  ...observed,
  hero_key: 'Example One',
  avg_score: null,
  avg_kills: null
}
const other = {
  ...observed,
  hero_key: 'Example Two',
  uses: 20,
  wins: 12,
  losses: 8,
  avg_score: 47.5,
  avg_kills: 1.2
}
const example = () => readHeroResults({ heroes: [observed, missing, other] })
describe('War hero measurements', () => {
  it('keeps a measured zero separate from a missing score or kill estimate', () => {
    const rows = example()
    expect(rows[0]).toMatchObject({ avgScore: 0, avgKills: 0 })
    expect(rows[1]).toMatchObject({ avgScore: null, avgKills: null })
    expect(average(null)).toBe('—')
    expect(average(0)).toBe('0.0')
    expect(average(1234.5)).toBe('1,234.5')
  })
  it.each(['avgScore', 'avgKills'] as const)(
    'keeps missing values last in either direction for %s',
    (key) => {
      const rows = example()
      expect(
        sortHeroes(rows, { key, direction: 'asc' }).map((row) => row[key])
      ).toEqual([0, key === 'avgScore' ? 47.5 : 1.2, null])
      expect(
        sortHeroes(rows, { key, direction: 'desc' }).map((row) => row[key])
      ).toEqual([key === 'avgScore' ? 47.5 : 1.2, 0, null])
      expect(rows[0]?.unit.name).toBe('Example Three')
    }
  )
  it('keeps the name tiebreak when sorting rates and identifies absent responses', () => {
    expect(
      sortHeroes(example(), { key: 'winRate', direction: 'desc' }).map(
        (row) => row.unit.name
      )
    ).toEqual(['Example One', 'Example Three', 'Example Two'])
    expect(readHeroResults({ heroes: [] })).toEqual([])
    expect(() => readHeroResults({})).toThrow()
    expect(() =>
      readHeroResults({ heroes: [{ ...observed, avg_score: 'bad' }] })
    ).toThrow()
  })
  it('requests the selected window of guild war seasons and the full hero catalog', () => {
    const url = new URL(heroUrl('defense', 8), 'https://example.test')
    expect(url.pathname).toBe('/api/wars/analytics/performance')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      side: 'defense',
      season_count: '8',
      limit: '500'
    })
  })
})
