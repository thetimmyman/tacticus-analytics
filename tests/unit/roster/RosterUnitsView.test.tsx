import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RosterUnitsView } from '@/app/(dashboard)/roster/components/RosterUnitsView'
import type { ProcessedRosterUnit } from '@/app/(dashboard)/roster/_lib/process-units'
import type { RosterFiltersApi } from '@/app/(dashboard)/roster/_lib/useRosterFilters'

// View mode is CSS-gated, so both grid and table exist in jsdom; assert the table.

const baseUnit: ProcessedRosterUnit = {
  id: 'unit-1',
  name: 'Alpha',
  faction: 'Ultramarines',
  grandAlliance: 'Imperial',
  progressionIndex: 10,
  xp: 0,
  xpLevel: 5,
  rank: 3, // overridden per-unit below — ranks must differ so an

  shards: 20,
  abilities: [{ id: 'a1', level: 2 }],
  rarity: 'Rare',
  rarityColor: 'text-blue-400',
  iconUrl: null
}

// Given order contradicts the claimed sort, so an internal re-sort fails.
const units: ProcessedRosterUnit[] = [
  { ...baseUnit, id: 'u1', name: 'Alpha', xpLevel: 5, rank: 1 },
  { ...baseUnit, id: 'u2', name: 'Beta', xpLevel: 8, rank: 2 },
  { ...baseUnit, id: 'u3', name: 'Gamma', xpLevel: 2, rank: 3 }
]

function makeRf(overrides: Partial<RosterFiltersApi> = {}): RosterFiltersApi {
  return {
    sortField: 'rank',
    sortDirection: 'desc',
    handleSort: vi.fn(),
    ...overrides
  } as unknown as RosterFiltersApi
}

const tableRowNames = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map(
      (row) =>
        within(row).getAllByRole('cell')[0]?.querySelector('.font-medium')
          ?.textContent
    )

describe('RosterUnitsView table', () => {
  afterEach(() => cleanup())

  it('renders headers in order and the given (externally sorted) row order', () => {
    render(
      <RosterUnitsView
        units={units}
        totalFilteredCount={units.length}
        viewMode="table"
        rf={makeRf()}
      />
    )

    const headers = within(screen.getByRole('table'))
      .getAllByRole('columnheader')
      .map((h) => h.textContent?.trim())
    expect(headers).toEqual([
      'Name',
      'Faction',
      'Alliance',
      'Rank',
      'Stars',
      'Level',
      'Rarity',
      'Shards',
      'Abilities'
    ])

    expect(tableRowNames()).toEqual(['Alpha', 'Beta', 'Gamma'])
  })

  it('forwards the clicked sortable column to the hook instead of sorting locally', () => {
    const handleSort = vi.fn()
    render(
      <RosterUnitsView
        units={units}
        totalFilteredCount={units.length}
        viewMode="table"
        rf={makeRf({ sortField: 'rank', sortDirection: 'desc', handleSort })}
      />
    )

    fireEvent.click(
      within(screen.getByRole('table')).getByRole('button', {
        name: /sort by name/i
      })
    )

    expect(handleSort).toHaveBeenCalledWith('name')
    expect(tableRowNames()).toEqual(['Alpha', 'Beta', 'Gamma'])
  })
})

describe('roster level and ability badges', () => {
  afterEach(() => cleanup())

  const withAbilities: ProcessedRosterUnit[] = [
    {
      ...baseUnit,
      id: 'u1',
      name: 'Alpha',
      xpLevel: 60,
      abilities: [
        { id: 'active', level: 35 },
        { id: 'passive', level: 32 }
      ]
    },
    { ...baseUnit, id: 'u2', name: 'Beta', xpLevel: 8, abilities: [] }
  ]

  it('shows Lv chip and A/P badges with spoken ability levels in the table', () => {
    render(
      <RosterUnitsView
        units={withAbilities}
        totalFilteredCount={2}
        viewMode="table"
        rf={makeRf()}
      />
    )
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    const alpha = within(rows[0])
    expect(alpha.getByText('Lv 60')).toBeTruthy()
    expect(alpha.getByText('A 35')).toBeTruthy()
    expect(alpha.getByText('P 32')).toBeTruthy()
    expect(alpha.getByText('Active ability level 35')).toBeTruthy()
    expect(alpha.getByText('Passive ability level 32')).toBeTruthy()
  })

  it('renders no ability badges when a unit has no recorded abilities', () => {
    render(
      <RosterUnitsView
        units={[withAbilities[1]]}
        totalFilteredCount={1}
        viewMode="table"
        rf={makeRf()}
      />
    )
    const row = within(screen.getByRole('table')).getAllByRole('row')[1]
    expect(within(row).queryByText(/ability level/)).toBeNull()
    expect(within(row).getByText('Lv 8')).toBeTruthy()
  })

  it('labels the tile ability levels for assistive technology', () => {
    render(
      <RosterUnitsView
        units={[withAbilities[0]]}
        totalFilteredCount={1}
        viewMode="grid"
        rf={makeRf()}
      />
    )
    const tile = screen.getByRole('button', { name: 'Alpha details' })
    expect(within(tile).getByText('Active ability level 35')).toBeTruthy()
    expect(within(tile).getByText('Passive ability level 32')).toBeTruthy()
    expect(within(tile).getByText('Lv 60')).toBeTruthy()
  })
})
