import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MatchupsPanel from './MatchupsPanel'
import { SnapshotStatus } from './SnapshotStatus'
import WarRoomAnalytics from './WarRoomAnalytics'
import { TEST_SNAPSHOT } from '@/app/lib/war/meta-insights/meta-insights.fixture'
import type { HeroUsage, MetaTeam } from './types'

const team: MetaTeam = {
  id: 'example',
  name: 'Attack line',
  guild_code: 'EXAMPLE',
  side: 'offense',
  priority: null,
  notes: null,
  use_against: null,
  heroes: ['genesPrimus', 'genesMagus', 'genesKelermorph'].map((unitId) => ({
    unitId,
    role: 'core'
  })),
  created_at: '2026-01-01',
  updated_at: '2026-01-01'
}
const base = {
  offense: [team],
  defense: [{ ...team, name: 'Wall', side: 'defense' as const, id: 'other' }],
  readinessById: new Map(),
  usedByUnit: new Map()
}

describe('War Room reports', () => {
  it('keeps a stale report identifiable and offers a refresh', async () => {
    const user = userEvent.setup()
    const refresh = vi.fn()
    const { rerender } = render(
      <SnapshotStatus loaded failed pending={false} refresh={refresh} />
    )
    expect(screen.getByRole('alert').textContent).toContain('previous report')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refresh).toHaveBeenCalledOnce()
    rerender(
      <SnapshotStatus loaded failed={false} pending={false} refresh={refresh} />
    )
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('uses the next available enemy if a refreshed snapshot loses the old type', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <MatchupsPanel {...base} snapshot={TEST_SNAPSHOT} />
    )
    const enemy = screen.getByRole('combobox', {
      name: 'Enemy defense'
    }) as HTMLSelectElement
    await user.selectOptions(enemy, 'CRIMJ')
    expect(enemy.value).toBe('CRIMJ')
    rerender(
      <MatchupsPanel
        {...base}
        snapshot={{ ...TEST_SNAPSHOT, matchups: { GSC: { Orks: [0, 75] } } }}
      />
    )
    expect(enemy.value).toBe('Orks')
    const table = screen.getByRole('table', { name: 'Offense matchups' })
    expect(within(table).getByText('0%')).toBeTruthy()
    expect(table.textContent).toContain('Small sample')
    expect(table.textContent).toContain('Unchecked')
    await user.click(screen.getByRole('checkbox', { name: 'Ready only' }))
    expect(screen.getAllByText(/No teams match/).length).toBeGreaterThan(0)
  })

  it('keeps missing level estimates distinct from zero holds', () => {
    render(
      <MatchupsPanel
        {...base}
        snapshot={{
          ...TEST_SNAPSHOT,
          levelHolds: { GSC: { 1: [0, 100] }, Mech: { 2: [20, 120] } }
        }}
      />
    )
    const table = screen.getByRole('table', { name: 'Defense hold rates' })
    expect(table.textContent).toContain('0%')
    expect(table.textContent).toContain('100')
    expect(table.textContent).toContain('No reported rate')
  })

  it('exposes player names and fieldings without needing a pointer hover', async () => {
    const user = userEvent.setup()
    const entry: HeroUsage = {
      unit_id: 'Example hero',
      war_id: 'w',
      player_id: 'a',
      player_name: 'First player',
      times_fielded: 3,
      times_died: 0,
      is_mow: false
    }
    render(
      <WarRoomAnalytics
        usage={[
          entry,
          { ...entry, player_id: 'b', player_name: 'Second player' }
        ]}
        myUsage={[entry]}
        catalog={undefined}
      />
    )
    const table = screen.getByRole('table', { name: 'Unit usage' })
    await user.click(
      within(table).getByRole('button', { name: /players who fielded/ })
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('First player')
    expect(dialog.textContent).toContain('Second player')
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('radio', { name: 'My usage' }))
    const mine = screen.getByRole('table', { name: 'Unit usage' })
    expect(within(mine).queryByText('Players')).toBeNull()
    expect(within(mine).getByText('3')).toBeTruthy()
    expect(within(mine).getByText('0')).toBeTruthy()
  })
})
