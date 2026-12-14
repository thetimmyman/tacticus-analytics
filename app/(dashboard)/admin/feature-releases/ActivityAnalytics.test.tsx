import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  render,
  screen,
  waitFor,
  within,
  fireEvent
} from '@testing-library/react'

import { ActivityAnalytics } from './ActivityAnalytics'
import {
  type ProfileActivity,
  parseActivity,
  intervalMs
} from '@/app/lib/analytics/profile-activity'

const end = Date.parse('2026-07-01T15:42:00Z')
const platform = {
  summary: {
    registered_users: 1200,
    clusters_with_guilds: 32,
    distinct_guilds_battle: 800,
    player_mappings: 7500,
    distinct_players_battle: 9304,
    boss_battle_records: 1234567,
    guild_war_battles: 12345
  },
  cachedAt: new Date(end).toISOString()
}
function report(daysBack = 30): ProfileActivity {
  return {
    summary: {
      asOf: new Date(end).toISOString(),
      totalClaimedUsers: 19,
      activeCount: 13,
      inactiveCount: 6,
      unrecordedCount: 2,
      activityRate: 68,
      daysBack
    },
    dailyActivity: Array.from({ length: daysBack }, (_, index) => {
      const at = end - (daysBack - index) * intervalMs
      const from = new Date(at).toISOString()
      return {
        from,
        date: from.slice(0, 10),
        until: new Date(at + intervalMs).toISOString(),
        count: index === daysBack - 1 ? 10 : index === 0 ? 3 : 0
      }
    }),
    guildActivity: [
      {
        guild_code: 'GA',
        guild_name: 'Guild Alpha',
        active: 8,
        total: 10,
        rate: 80
      },
      {
        guild_code: 'GB',
        guild_name: 'Guild Beta',
        active: 5,
        total: 9,
        rate: 56
      }
    ],
    roleActivity: [{ role: 'member', active: 13, total: 19, rate: 68 }],
    clusterActivity: [
      { cluster: 'CA', name: 'Northern Pact', active: 8, total: 10, rate: 80 },
      { cluster: 'CB', name: 'Other alliance', active: 5, total: 9, rate: 56 }
    ],
    filters: {
      guilds: [
        { guild_code: 'GA', display_name: 'Guild Alpha', cluster_code: 'CA' },
        { guild_code: 'GB', display_name: 'Guild Beta', cluster_code: 'CB' }
      ],
      clusters: ['CA', 'CB'],
      clusterNames: { CA: 'Northern Pact', CB: 'Other alliance' },
      roles: ['leader', 'member']
    }
  }
}

let fetchMock: ReturnType<typeof vi.fn>
const ok = (payload: unknown) => Response.json(payload)
const reportFor = (path: string) =>
  report(
    Number(
      new URL(path, 'https://example.com').searchParams.get('days_back')
    ) || 30
  )
const normal = (path: string) =>
  ok(path.includes('platform-summary') ? platform : reportFor(path))

beforeEach(() => {
  fetchMock = vi.fn(async (path: string) => normal(path))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
async function renderLoaded() {
  render(<ActivityAnalytics />)
  await screen.findByRole('table', { name: 'Activity by guild' })
}
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
const calls = () => fetchMock.mock.calls.map(([name]) => String(name))
const guilds = () => screen.getByRole('table', { name: 'Activity by guild' })

// Narrows indexed access under noUncheckedIndexedAccess.
function rowAt(table: HTMLElement, index: number): HTMLElement {
  const row = within(table).getAllByRole('row')[index]
  if (!row) throw new Error(`No row at index ${index}`)
  return row
}

describe('Last recorded activity', () => {
  it('renders the Guild Activity table headers, default active-desc order, and re-sorts on header click', async () => {
    await renderLoaded()

    const table = guilds()

    const headers = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent?.trim())
    expect(headers).toEqual(['Guild', 'Active', 'Total', 'Rate'])

    let firstRow = rowAt(table, 1)
    expect(within(firstRow).getByText('Guild Alpha')).toBeTruthy()

    const guildHeader = within(table).getByRole('columnheader', {
      name: /guild/i
    })
    fireEvent.click(within(guildHeader).getByRole('button'))

    await waitFor(() => {
      firstRow = rowAt(table, 1)
      expect(within(firstRow).getByText('Guild Beta')).toBeTruthy()
    })
  })

  it('keeps the selected interval available to keyboard and touch users', async () => {
    await renderLoaded()
    const slider = screen.getByRole('slider', { name: 'Activity interval' })
    expect(slider.getAttribute('aria-valuetext')).toContain('10 profiles')
    fireEvent.change(slider, { target: { value: '0' } })
    expect(slider.getAttribute('aria-valuetext')).toContain('3 profiles')
    fireEvent.click(screen.getByRole('button', { name: 'Next interval' }))
    expect(slider.getAttribute('aria-valuetext')).toContain('0 profiles')
    fireEvent.click(screen.getByRole('radio', { name: 'Roles' }))
    expect(
      within(screen.getByRole('table', { name: 'Activity by role' })).getByText(
        'Member'
      )
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Clusters' }))
    expect(
      within(
        screen.getByRole('table', { name: 'Activity by cluster' })
      ).getByText('Northern Pact')
    ).toBeTruthy()
    expect(calls()).toHaveLength(2)
  })
  it('keeps a guild when compatible and removes it when moving to a different cluster', async () => {
    await renderLoaded()
    change('Guild', 'GA')
    await waitFor(() => expect(calls().at(-1)).toContain('guild_code=GA'))
    change('Cluster', 'CA')
    await waitFor(() => expect(calls().at(-1)).toContain('cluster_code=CA'))
    expect(calls().at(-1)).toContain('guild_code=GA')
    change('Cluster', 'CB')
    await waitFor(() => expect(calls().at(-1)).toContain('cluster_code=CB'))
    expect(calls().at(-1)).not.toContain('guild_code')
    change('Role', 'leader')
    await waitFor(() => expect(calls().at(-1)).toContain('role=leader'))
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await waitFor(() =>
      expect(calls().at(-1)).toEqual(
        '/api/admin/activity-analytics?days_back=30'
      )
    )
    expect(calls().filter((s) => s.includes('/platform-summary'))).toHaveLength(
      1
    )
  })
  it('rejects partial distributions and broken intervals', () => {
    const data = report()
    expect(() => parseActivity({ ...data, roleActivity: [] })).toThrow()
    const day = data.dailyActivity[0]
    if (!day) throw Error('Missing fixture')
    day.from = new Date(end).toISOString()
    expect(() => parseActivity(data)).toThrow()
  })
  it('discards even a late non-cancellable response', async () => {
    let resolve: (reply: Response) => void = () => {}
    fetchMock.mockImplementation(async (path: string) =>
      path.includes('days_back=7')
        ? new Promise<Response>((done) => {
            resolve = done
          })
        : normal(path)
    )
    await renderLoaded()
    change('Window', '7')
    await waitFor(() => expect(calls().at(-1)).toContain('days_back=7'))
    expect(screen.queryByRole('table')).toBeNull()
    change('Window', '90')
    const slider = await screen.findByRole('slider')
    resolve(ok(report(7)))
    await new Promise((done) => setTimeout(done, 15))
    expect(slider.getAttribute('max')).toEqual('89')
    expect(screen.getByRole('slider')).toEqual(slider)
  })
  it('keeps the platform snapshot visible during a report failure and retries in scope', async () => {
    await renderLoaded()
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }))
    change('Window', '14')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retry activity' })
    )
    expect(screen.getByText('1,234,567')).toBeTruthy()
    await screen.findByRole('table')
    expect(calls().at(-1)).toContain('days_back=14')
  })
  it('recovers the independent platform counts without reloading the report', async () => {
    let slow = true
    fetchMock.mockImplementation(async (path: string) =>
      slow && path.includes('platform-summary')
        ? ok({ summary: {} })
        : normal(path)
    )
    await renderLoaded()
    slow = false
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retry platform totals' })
    )
    await screen.findByText('1,234,567')
    expect(
      calls().filter((s) => s.includes('activity-analytics'))
    ).toHaveLength(1)
  })
})
