import { describe, expect, it } from 'vitest'
import { exampleMembers } from '../../../.storybook/fixtures/guild-members'
import {
  getTokenUsageSummary,
  getBombStatus
} from '@/app/(dashboard)/guild-management/members/components/utils'
import type {
  TokenUsageData,
  BossPerformanceData
} from '@/app/(dashboard)/guild-management/members/components/types'
import {
  directoryRows,
  strongest,
  assignmentLabel,
  profileScope
} from '@/app/(dashboard)/guild-management/members/components/directory'
const people = exampleMembers()
const atlas = people[0]!,
  cedar = people[1]!,
  finch = people[2]!
const record: TokenUsageData = {
  player_id: atlas.player_id,
  tokens_used: 20,
  max_possible: 24,
  tokens_available: 2,
  bombs_available_live: 0,
  bombs_available: 1
}
const name = atlas.display_name!
const balances = { [name]: record }
describe('Guild members', () => {
  it('never reports season spending as a live balance or a missing bomb as spent', () => {
    const missing = {
      [name]: { ...record, tokens_available: null, bombs_available_live: null }
    }
    expect(getTokenUsageSummary(atlas, missing)).toBeNull()
    expect(getBombStatus(atlas, missing)).toBeNull()
    const zero = { [name]: { ...record, tokens_available: 0 } }
    expect(getTokenUsageSummary(atlas, zero)?.available).toBe(0)
    expect(getBombStatus(atlas, zero)?.available).toBe(false)
  })
  it('uses the stable player record first and ignores conflicting names', () => {
    const other = {
      ...record,
      player_id: cedar.player_id,
      tokens_available: 3,
      bombs_available_live: 1
    }
    const data = { [name]: other, [atlas.player_id]: record }
    expect(getTokenUsageSummary(atlas, data)?.available).toBe(2)
    expect(getBombStatus(atlas, data)?.available).toBe(false)
    expect(getTokenUsageSummary(atlas, { [name]: other })).toBeNull()
    expect(getBombStatus(atlas, { [name]: other })).toBeNull()
    expect(
      getTokenUsageSummary(atlas, {
        'norm:example atlas': { ...record, player_id: null }
      })?.available
    ).toBe(2)
  })
  const third = {
    ...record,
    player_id: finch.player_id,
    tokens_used: 1,
    tokens_available: 3
  }
  const metrics = { ...balances, [finch.player_id]: third }
  const bosses = {
    [name]: [
      { display_key: 'L1', player_vs_guild_avg: -12 },
      { display_key: 'L2', player_vs_guild_avg: 9 }
    ] as BossPerformanceData[]
  }
  const make = (criteria: Partial<Parameters<typeof directoryRows>[1]>) =>
    directoryRows(
      [finch, atlas, cedar],
      {
        search: '',
        scope: 'all',
        role: 'all',
        sort: { column: 'player', direction: 'asc' },
        ...criteria
      },
      metrics,
      bosses
    )
  it('sorts the measures visible in the roster, always leaving unknowns last', () => {
    expect(make({})).toEqual([atlas, cedar, finch])
    expect(make({ sort: { column: 'role', direction: 'asc' } })[0]).toBe(finch)
    expect(make({ sort: { column: 'token', direction: 'asc' } })).toEqual([
      atlas,
      finch,
      cedar
    ])
    expect(make({ sort: { column: 'token', direction: 'desc' } })).toEqual([
      finch,
      atlas,
      cedar
    ])
    expect(strongest(bosses[name]!)).toMatchObject({ display_key: 'L2' })
    expect(make({ sort: { column: 'performance', direction: 'asc' } })[0]).toBe(
      atlas
    )
  })
  it('combines role, name, Discord and follow-up filters', () => {
    expect(make({ search: '  Sample-PILOT-0 ', role: 'member' })).toEqual([
      atlas
    ])
    expect(make({ scope: 'unclaimed' })).toEqual([cedar])
    expect(make({ scope: 'unassigned', role: 'member' })).toEqual([cedar])
    expect(make({ scope: 'unclaimed', search: 'Atlas' })).toEqual([])
    expect(
      profileScope(
        { ...atlas, primary_boss: null, secondary_boss: 'Mortarion' },
        'unassigned'
      )
    ).toBe(false)
    expect(assignmentLabel(cedar)).toBe('Unassigned')
  })
})
