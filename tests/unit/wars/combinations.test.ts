import { describe, it, expect } from 'vitest'
import { combinationRows } from '../../../.storybook/fixtures/war-combinations'
import {
  combinationUrl,
  readReport,
  selectTeams,
  splitTeams,
  teamUnit,
  teamHref,
  defaultChoice,
  readChoice,
  rate
} from '@/app/(dashboard)/wars/_components/combinations'
import type {
  Team,
  Choice
} from '@/app/(dashboard)/wars/_components/combinations'
const units = [
  'Example Élan',
  'Example Northwind',
  'Example Eastwind',
  'Example Snowdrift',
  'Example Woodland'
].map((name) => teamUnit(name))
const line: Team = {
  id: 'example',
  units,
  uses: 20,
  wins: 16,
  winRate: 80,
  flex: []
}
const alt: Team = {
  ...line,
  id: 'other',
  units: [...units.slice(1), teamUnit('Example Riverbank')],
  uses: 40,
  wins: 30,
  winRate: 75
}
const options = (patch: Partial<Choice> = {}): Choice => ({
  ...defaultChoice(5),
  ...patch
})
describe('War team results', () => {
  it('searches all returned teams for several heroes in any order', () => {
    const teams = Array.from({ length: 198 }, (_, n) => ({
      ...alt,
      id: 'set-' + n
    }))
    const found = selectTeams(
      [...teams, line],
      options({ search: ' woodland  ELAN ' })
    )
    expect(found).toEqual([line])
    expect(
      selectTeams([line, alt], options({ search: 'Example Riverbank élan' }))
    ).toEqual([])
  })
  it('preserves the sample, ranks by rate and then by uses, and does not mutate the response', () => {
    const tie = { ...alt, id: 'more', wins: 32, winRate: 80 }
    const small = { ...line, id: 'tiny', wins: 1, uses: 1, winRate: 100 }
    const rows = [alt, small, line, tie]
    expect(selectTeams(rows, options())).toEqual([tie, line, alt])
    expect(selectTeams(rows, options({ min: 1 }))[0]).toBe(small)
    expect(selectTeams(rows, options({ sort: 'uses' }))).toEqual([
      tie,
      alt,
      line
    ])
    expect(rows).toEqual([alt, small, line, tie])
    expect(rate(82.3)).toBe('82.3%')
  })
  it('compares by hero identity, regardless of slot position and spelling', () => {
    const pair = splitTeams(line, {
      ...alt,
      units: alt.units.map((unit) => ({ ...unit, name: 'New ' + unit.name }))
    })
    expect(pair.shared).toHaveLength(4)
    expect(pair.left.map((u) => u.name)).toEqual(['Example Élan'])
    expect(pair.right.map((u) => u.name)).toEqual(['New Example Riverbank'])
  })
  it('targets the correct global source with a separate war period and sample size', () => {
    const link = new URL(
      combinationUrl('defense', options({ season: 31, level: 4, size: 2 })),
      'https://example.test'
    )
    expect(link.pathname).toBe('/api/wars/analytics/cores')
    expect(Object.fromEntries(link.searchParams)).toMatchObject({
      side: 'defense',
      seasons: '31',
      battlefield_levels: '4',
      core_size: '2',
      limit: '500'
    })
    expect(combinationUrl('offense', options())).not.toContain('seasons=')
    expect(combinationUrl('offense', options())).toContain('/lineups?')
  })
  it('keeps the raid season distinct when comparing the other side', () => {
    const choice = options({
      season: 32,
      level: 5,
      search: 'Example Snowdrift & Example Woodland',
      size: 2,
      sort: 'uses',
      min: 10
    })
    const to = new URL(
      teamHref('/wars/cores/defense', '112', choice),
      'https://example.test'
    )
    expect(to.searchParams.get('season')).toBe('112')
    expect(readChoice(to.searchParams, 3)).toEqual(choice)
    expect(
      readChoice(
        new URLSearchParams('season=33&warSeason=bad&size=2&level=93'),
        5
      )
    ).toEqual(defaultChoice(5))
  })
  it('handles defense holds once, including zero, five hero keys and the full 500-row sample', () => {
    const url = new URL(
      combinationUrl('defense', options()),
      'https://example.test'
    )
    const report = readReport(combinationRows(url, 'capped'), 5)
    expect(report.teams).toHaveLength(500)
    expect(report.teams[0]?.units).toHaveLength(5)
    expect(report.teams[5]).toMatchObject({ wins: 0, winRate: 0 })
    expect(report.filters.seasons).toContain(34)
  })
  it('keeps flex appearances separate from the core and accepts decimal text', () => {
    const url = new URL(
      combinationUrl('offense', options({ size: 3 })),
      'https://example.test'
    )
    const report = readReport(combinationRows(url, 'trio'), 3)
    expect(report.teams[0]?.units).toHaveLength(3)
    expect(report.teams[0]?.flex[0]).toMatchObject({
      uses: 58,
      frequency: 49.6,
      winRate: 92.3
    })
    expect(report.teams[2]?.flex).toEqual([])
  })
  it('distinguishes a failed or malformed response from an empty report', () => {
    expect(() => readReport({}, 5)).toThrow()
    expect(() => readReport({ lineups: [{}] }, 5)).toThrow()
    expect(readReport({ lineups: [] }, 5).teams).toEqual([])
  })
})
