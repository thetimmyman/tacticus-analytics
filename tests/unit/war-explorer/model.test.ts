import { describe, expect, it } from 'vitest'
import {
  buildZoneSearchClauses,
  isValidWarExplorerTab,
  explorerSelection,
  explorerHref,
  zoneScores,
  playerLabel,
  resultLabel,
  searchClauses
} from '@/app/(dashboard)/war-explorer/explorer-model'

describe('war explorer model', () => {
  it('validates supported URL tabs', () => {
    expect(isValidWarExplorerTab('activity')).toBe(true)
    expect(isValidWarExplorerTab('unknown')).toBe(false)
    expect(isValidWarExplorerTab(null)).toBe(false)
  })
  it('expands display-name searches to canonical zone types', () => {
    const clauses = buildZoneSearchClauses('Vox-Station')
    expect(clauses).toContain('zone_type.ilike."%Vox-Station%"')
    expect(clauses).toContain('zone_type.eq.ComsStation')
  })
  it('quotes punctuation and matches a literal underscore and percent on both names', () => {
    const expected = JSON.stringify('%A,(B)\\_\\%%')
    const pattern = searchClauses('A,(B)_%')
    expect(pattern).toContain('player_name.ilike.' + expected)
    expect(pattern).toContain('defender_player_name.ilike.' + expected)
  })
  it.each(['-1', '2a', 'NaN', '1.2', '9'.repeat(20)])(
    'ignores malformed page %s and a filter from another tab',
    (page) => {
      expect(
        explorerSelection(
          new URLSearchParams({
            page,
            tab: 'zones',
            filter: 'win',
            sort: 'score'
          })
        )
      ).toMatchObject({ page: 0, tab: 'zones', filter: '', sort: '' })
    }
  )
  it('keeps a real zero, counts missing points and splits both sides', () => {
    const attempts = [
      { score_earned: 0, is_guild_member: true },
      { score_earned: 13, is_guild_member: false },
      { score_earned: null, is_guild_member: false },
      { score_earned: 80, is_guild_member: false }
    ]
    expect(zoneScores(attempts, true)).toEqual({
      score: 0,
      recorded: 1,
      count: 1
    })
    expect(zoneScores(attempts, false)).toEqual({
      score: 93,
      recorded: 2,
      count: 3
    })
    expect(zoneScores([], false)).toEqual({
      score: null,
      recorded: 0,
      count: 0
    })
    expect(zoneScores(attempts.slice(2, 3), false)).toEqual({
      score: null,
      recorded: 0,
      count: 1
    })
  })
  it('does not surface opaque player keys or replace player names with short codes', () => {
    expect(playerLabel('a'.repeat(24))).toBe('Unknown player')
    expect(playerLabel('  CAFE  ')).toBe('CAFE')
  })
  it('never awards a provisional or cancelled result', () => {
    expect(resultLabel('cancelled', 'win')).toBe('Cancelled')
    expect(resultLabel('active', 'loss')).toBe('Active')
    expect(resultLabel('completed', 'win')).toBe('Win')
  })
  it('retains shareable paging, match scope and unrelated navigation context', () => {
    const params = new URLSearchParams(
      'season=112&page=2&tab=zones&filter=completed&q=Vox&war=sample&mode=list'
    )
    const selection = explorerSelection(params)
    expect(selection).toMatchObject({
      tab: 'zones',
      filter: 'completed',
      q: 'Vox',
      page: 2,
      war: 'sample'
    })
    const url = new URL(
      explorerHref(params, {
        ...selection,
        page: 0,
        tab: 'activity',
        filter: '',
        q: ''
      }),
      'https://example.org'
    )
    expect(Object.fromEntries(url.searchParams.entries())).toEqual({
      season: '112',
      tab: 'activity',
      war: 'sample',
      mode: 'list'
    })
    expect(params.get('page')).toBe('2')
  })
})
