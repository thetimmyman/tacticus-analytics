import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import MetaTeamTable from './MetaTeamTable'
import type { MetaTeam, TeamReadiness } from './types'

const team: MetaTeam = {
  id: '10000000-0000-4000-8000-000000000001',
  guild_code: 'OTHER',
  name: 'Ork swarm',
  side: 'offense',
  priority: 1,
  notes: null,
  use_against: null,
  heroes: [{ unitId: 'alpha', role: 'core' }],
  created_at: '2026-09-25T00:00:00.000Z',
  updated_at: '2026-09-25T00:00:00.000Z'
}

function renderTable(readinessAvailable: boolean) {
  return render(
    <MetaTeamTable
      teams={[team]}
      readinessById={new Map()}
      usedByUnit={new Map()}
      catalog={undefined}
      canEdit={false}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      getHeroById={() => undefined}
      readinessAvailable={readinessAvailable}
      rosterStatus="ready"
      minRankIndex={null}
    />
  )
}

describe('MetaTeamTable readiness availability', () => {
  it('does not present uncomputed readiness as ready', () => {
    renderTable(false)

    const table = screen.getByRole('table')
    expect(within(table).getByText('Ork swarm')).toBeTruthy()
    expect(within(table).queryByText('Readiness')).toBeNull()
    expect(within(table).queryByText('Gear floor')).toBeNull()
    expect(within(table).queryByText('ready')).toBeNull()
  })

  it('shows readiness columns for the caller own guild', () => {
    renderTable(true)

    const table = screen.getByRole('table')
    expect(within(table).getByText('Readiness')).toBeTruthy()
    expect(within(table).getByText('Gear floor')).toBeTruthy()
  })
})

function readiness(teamId: string, floor: number | null): TeamReadiness {
  return {
    team_id: teamId,
    team_name: teamId,
    team_side: 'offense',
    team_priority: null,
    heroes: [],
    floor_rank_index: floor,
    floor_rank_name: null,
    ready: true,
    weakest_unit_id: null,
    missing_units: []
  }
}

function teamNamed(id: string, name: string, useAgainst: string | null) {
  return { ...team, id, name, priority: null, use_against: useAgainst }
}

function rowNames(table: HTMLElement) {
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map(
      (row) =>
        within(within(row).getByRole('rowheader')).getByRole('heading')
          .textContent ?? ''
    )
}

describe('MetaTeamTable use against and sorting', () => {
  const teams = [
    teamNamed('t-low', 'Low floor', 'Death Guard'),
    teamNamed('t-high', 'High floor', null),
    teamNamed('t-none', 'No floor', 'CRIMJ')
  ]
  const readinessById = new Map([
    ['t-low', readiness('t-low', 9)],
    ['t-high', readiness('t-high', 17)],
    ['t-none', readiness('t-none', null)]
  ])

  function renderSortable() {
    return render(
      <MetaTeamTable
        teams={teams}
        readinessById={readinessById}
        usedByUnit={new Map()}
        catalog={undefined}
        canEdit={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        getHeroById={() => undefined}
        rosterStatus="ready"
        minRankIndex={null}
      />
    )
  }

  it('shows the use against text and a dash when unset', () => {
    renderSortable()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Use against')).toBeTruthy()
    expect(within(table).getByText('Death Guard')).toBeTruthy()
    expect(within(table).getByText('CRIMJ')).toBeTruthy()
  })

  it('sorts by gear floor, highest first, then reverses', () => {
    renderSortable()
    const table = screen.getByRole('table')
    const floorHeader = within(table).getByRole('button', {
      name: /gear floor/i
    })

    fireEvent.click(floorHeader)
    expect(rowNames(table)).toEqual(['High floor', 'Low floor', 'No floor'])

    fireEvent.click(floorHeader)
    expect(rowNames(table)).toEqual(['No floor', 'Low floor', 'High floor'])
  })

  it('sorts by use against text', () => {
    renderSortable()
    const table = screen.getByRole('table')
    fireEvent.click(within(table).getByRole('button', { name: /use against/i }))
    expect(rowNames(table)[0]).toBe('Low floor')
  })
})
