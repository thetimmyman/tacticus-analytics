import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RosterDevelopmentClient } from '@/app/(dashboard)/roster-development/RosterDevelopmentClient'
import {
  analyzeRoster,
  normalizeUnitName
} from '@/app/lib/roster-development/analysis'

const route = vi.hoisted(() => ({
  search: '',
  push: vi.fn(),
  replace: vi.fn()
}))
vi.mock('next/navigation', () => ({
  useRouter: () => route,
  useSearchParams: () => new URLSearchParams(route.search)
}))
vi.mock(
  '@/app/(dashboard)/roster-development/components/MemberGapAnalysisTab',
  () => ({
    MemberGapAnalysisTab: ({ season }: { season: string }) => (
      <p>Member sample {season}</p>
    )
  })
)
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))

function report(season = '112') {
  const samples = ['Example Hero', 'Example Engine'].map(
    (unit) => new Set([normalizeUnitName(unit)])
  )
  const data = analyzeRoster({
    roster: new Set(samples.flatMap((s) => [...s])),
    memberRosters: samples,
    teams: [
      {
        boss_type: 'Magnus',
        team_composition: 'Example Hero + Example Engine',
        rarity_set: 'M3',
        damage_p90: 20000,
        damage_avg: 11000,
        attack_count: 42,
        encounter_index: 1,
        sub_boss_name: 'Example Prime'
      },
      {
        boss_type: 'Riptide',
        team_composition: 'Example Hero',
        rarity_set: 'M2',
        damage_p90: 12000,
        damage_avg: 9000,
        attack_count: 40,
        encounter_index: 0
      },
      {
        boss_type: 'Mortarion',
        team_composition: 'Example Hero, Example Pilot',
        rarity_set: 'M4',
        damage_p90: 19000,
        damage_avg: 9000,
        attack_count: 32,
        encounter_index: 0
      }
    ]
  })
  return {
    guild_code: 'EXAMPLE',
    season,
    summary: {
      members_total: 3,
      members_with_roster: 2,
      members_with_api_key: 2,
      roster_coverage_pct: 67,
      hero_count: 2,
      missing_heroes: 1,
      meta_teams_analyzed: 3,
      roster_complete: false,
      partial_roster: true
    },
    ...data,
    hero_icons: {},
    warnings: []
  }
}
function openReport(
  search: string,
  fetchMock = vi.fn().mockImplementation(async () => Response.json(report()))
) {
  route.search = search
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  const view = (
    <QueryClientProvider client={client}>
      <RosterDevelopmentClient guildCode="EXAMPLE" />
    </QueryClientProvider>
  )
  const rendered = render(view)
  return {
    fetchMock,
    navigate: (params: string) => {
      route.search = params
      rendered.rerender(
        <QueryClientProvider client={client}>
          <RosterDevelopmentClient guildCode="EXAMPLE" />
        </QueryClientProvider>
      )
    }
  }
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})
describe('Roster Development', () => {
  it('links a missing unit to its exact lineups, preserving season and unrelated parameters', async () => {
    const { fetchMock } = openReport('season=112&density=compact')
    const item = await screen.findByRole('button', {
      name: /lineups with Example Pilot/i
    })
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      '/api/roster-development/analysis?season=112'
    )
    expect(screen.getByText(/partial sample/i)).toBeTruthy()
    fireEvent.click(item)
    const params = new URL(route.push.mock.calls[0]?.[0], 'https://example.com')
      .searchParams
    expect(Object.fromEntries(params)).toMatchObject({
      season: '112',
      density: 'compact',
      tab: 'compositions',
      unit: 'Example Pilot'
    })
  })
  it('keeps individual, split and missing ownership distinct and narrows to one boss and stage', async () => {
    openReport('season=112&tab=compositions&boss=Magnus')
    expect(await screen.findByText('Split ownership')).toBeTruthy()
    expect(screen.getByText('Prime 1 · Example Prime')).toBeTruthy()
    expect(screen.queryByText('Example Pilot')).toBeNull()
    const link = screen.getByRole('link', { name: /Meta Atlas.*Magnus/i })
    expect(link.getAttribute('href')).toContain('boss=Magnus')
    expect(link.getAttribute('href')).toContain('rarity=M3')
    expect(link.getAttribute('href')).toContain('season=112')
  })
  it('does not request guild rosters while opening member analysis directly', () => {
    const { fetchMock } = openReport('tab=members&season=111')
    expect(screen.getByText('Member sample 111')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('avoids duplicate roster calls when switching sections and hides the old sample on season changes', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(report()))
      .mockImplementationOnce(() => new Promise(() => {}))
    const { navigate } = openReport('season=112', fetcher)
    await screen.findByText('Example Pilot')
    navigate('season=112&tab=development')
    await screen.findByText('Example Hero')
    expect(fetcher).toHaveBeenCalledTimes(1)
    navigate('season=111&tab=development')
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('Example Hero')).toBeNull()
  })
  it('can recover from an unavailable report and keeps member analysis reachable', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json(report()))
    openReport('season=112', fetcher)
    const retry = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.getByRole('tab', { name: 'Member Analysis' })).toBeTruthy()
    fireEvent.click(retry)
    await screen.findByText('Example Pilot')
  })
  it('discards another guild’s report even on a successful response', async () => {
    openReport(
      'season=112',
      vi
        .fn()
        .mockResolvedValue(Response.json({ ...report(), guild_code: 'OTHER' }))
    )
    await screen.findByRole('button', { name: 'Try again' })
    expect(screen.queryByText('Example Pilot')).toBeNull()
  })
})
