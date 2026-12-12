/** @vitest-environment happy-dom */
import {
  render,
  screen,
  within,
  fireEvent,
  waitFor
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { planDays } from '@/app/(dashboard)/boss-assignments/season-planner/plan-days'
import SeasonPlannerClient from '@/app/(dashboard)/boss-assignments/season-planner/SeasonPlannerClient'
import {
  planningApi,
  seasonConfigs,
  rotations,
  examplePlan
} from '../../../.storybook/fixtures/season-planning'
vi.mock('@/app/components/ui/HeroUnitPortrait', () => ({
  HeroUnitPortrait: () => null
}))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({ labelFor: (name: string) => name })
}))
afterEach(() => vi.unstubAllGlobals())

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const archive = () => within(screen.getByLabelText('Saved season plans'))
const results = () => within(screen.getByLabelText('Season plan results'))

async function setup(scene = 'officer', desktopMode = false) {
  const respond = planningApi(scene)
  const requests: Array<{ url: URL; method: string; body?: string }> = []
  vi.stubGlobal('fetch', async (raw: string, init?: RequestInit) => {
    const url = new URL(raw, 'https://example.test')
    const method = init?.method ?? 'GET'
    requests.push({ url, method, body: init?.body as string | undefined })
    if (scene === 'split' && url.pathname.endsWith('/generate')) {
      const split = examplePlan()
      const first = split.plan.sessions[0]!.actions[0]!
      first.bossName = 'Anuphet'
      first.encounterId = 1
      return Response.json(split)
    }
    if (scene === 'invalid-saved' && url.searchParams.has('id'))
      return Response.json({ plan: { id: 'example-saved', plan: {} } })
    if (scene === 'earlier' && url.searchParams.has('id')) {
      return Response.json({
        plan: {
          id: 'example-saved',
          plan: {
            ...examplePlan('110'),
            sessions_per_day: 3,
            lookback_days: 45
          }
        }
      })
    }
    return respond(url, method, init)
  })
  const user = userEvent.setup()
  render(
    <SeasonPlannerClient
      canEdit
      desktopMode={desktopMode}
      savedSeasons={['112', '111']}
      currentSeasonIndex={1}
      initialSeason="112"
      initialConfigId="example-first"
      liveConfigId="example-first"
      allSeasons={rotations}
      seasonConfigResolutions={
        scene === 'auto-rotation' ? undefined : seasonConfigs
      }
    />
  )
  await screen.findByTestId('snapshot-panel')
  return { requests, user }
}
describe('Season planning', () => {
  it.each(['', '0', '-1', '183', '2.7', '2e2'])(
    'does not silently replace a lookback of "%s" with different days',
    async (value) => {
      const { requests } = await setup()
      const days = screen.getByLabelText('Lookback days')
      fireEvent.change(days, { target: { value } })
      expect(days).toHaveAttribute('aria-invalid', 'true')
      expect(button('Generate Plan')).toBeDisabled()
      expect(button(/load roster/i)).toBeDisabled()
      expect(requests.some((r) => r.url.pathname.endsWith('/generate'))).toBe(
        false
      )
      fireEvent.change(days, { target: { value: '18' } })
      expect(button('Generate Plan')).toBeEnabled()
    }
  )
  it('rejects partial or decimal season input before consulting the service', async () => {
    const { requests } = await setup()
    const season = screen.getByLabelText(/season \(optional\)/i)
    fireEvent.change(season, { target: { value: '112.4' } })
    expect(season).toHaveAttribute('aria-invalid', 'true')
    expect(button('Generate Plan')).toBeDisabled()
    expect(screen.queryByTestId('snapshot-panel')).not.toBeInTheDocument()
    expect(
      requests.filter((r) => r.url.pathname.endsWith('/snapshot'))
    ).toHaveLength(1)
  })
  it('does not present a malformed archived response as loaded', async () => {
    const { user } = await setup('invalid-saved')
    await user.click(await archive().findByRole('button', { name: 'Load' }))
    expect(await archive().findByRole('alert')).toHaveTextContent(
      /unavailable/i
    )
    expect(archive().queryByText('Loaded')).toBeNull()
  })
  it('confirms permanent deletion of a saved plan and leaves it available after cancellation', async () => {
    const { user, requests } = await setup('saved-officer', true)
    const remove = await archive().findByRole('button', { name: 'Delete' })
    await user.click(remove)
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      /delete saved plan/i
    )
    expect(requests.some((r) => r.method === 'DELETE')).toBe(false)
    await user.keyboard('{Escape}')
    expect(remove).toHaveFocus()
    await user.click(remove)
    await user.click(button('Delete plan'))
    await waitFor(() => expect(archive().queryByText('Load')).toBeNull())
    expect(requests.filter((r) => r.method === 'DELETE')).toHaveLength(1)
  })
  it('puts saving and retry feedback alongside the schedule a player is reviewing', async () => {
    const { user } = await setup('save-error')
    await user.click(button('Generate Plan'))
    expect(results().queryByRole('button', { name: 'Save Plan' })).toBeEnabled()
    await user.click(button('Save Plan'))
    expect(
      await results().findByLabelText('Season plan save error')
    ).toHaveTextContent(/could not be saved/i)
    await user.click(button('Save Plan'))
    expect(
      await results().findByLabelText('Season plan save result')
    ).toHaveTextContent('Plan saved')
  })
  it('preserves a refused save for retry without creating duplicate copies from repeated clicks', async () => {
    const { user, requests } = await setup('save-error')
    await user.click(button('Generate Plan'))
    await user.click(button('Save Plan'))
    expect(
      await screen.findByLabelText('Season plan save error')
    ).toHaveTextContent(/could not be saved/i)
    await user.click(button('Save Plan'))
    expect(
      await screen.findByLabelText('Season plan save result')
    ).toHaveTextContent('Plan saved')
    expect(screen.queryByText('example-saved-1')).toBeNull()
    expect(button('Plan saved')).toBeDisabled()
    expect(
      requests.filter((r) => r.url.pathname.endsWith('/save'))
    ).toHaveLength(2)
  })
  it('carries a saved run’s actual season and generation inputs into roster comparisons', async () => {
    const { user, requests } = await setup('earlier')
    await user.click(await archive().findByRole('button', { name: 'Load' }))
    expect(await results().findByText(/Season 110/)).toBeInTheDocument()
    await user.click(button(/load roster/i))
    const request = requests.find((r) =>
      r.url.pathname.endsWith('/roster-strategy')
    )
    expect(JSON.parse(request!.body!)).toMatchObject({
      season: '110',
      sessions_per_day: 3,
      lookback_days: 45
    })
  })
  it('scopes player totals to the displayed time window and opens a member’s sessions', async () => {
    const { user } = await setup()
    await user.click(button('Generate Plan'))
    const output = results()
    expect(
      await output.findByRole('heading', { name: /Sessions \(48h\)/ })
    ).toBeInTheDocument()
    await user.click(output.getByRole('radio', { name: '24h' }))
    expect(
      output.getByRole('heading', { name: 'Sessions (24h)' })
    ).toBeInTheDocument()
    await user.click(output.getByRole('tab', { name: 'Players' }))
    expect(
      within(output.getByRole('tabpanel')).getAllByRole('row')
    ).toHaveLength(9)
    await user.click(button('Sessions for Example Atlas'))
    expect(
      output.getByRole('combobox', { name: 'Show sessions for' })
    ).toHaveDisplayValue('Example Atlas')
    expect(
      output.getByRole('status', { name: 'Session count' })
    ).toHaveTextContent('1 of 8')
    await user.click(output.getByRole('radio', { name: 'Full plan' }))
    expect(
      output.getByRole('status', { name: 'Session count' })
    ).toHaveTextContent('4 of 40')
    expect(output.getByText('Season total')).toBeInTheDocument()
  })
  it('shows every target in a split session and counts a boss and its prime as a single stage', async () => {
    const { user } = await setup('split')
    await user.click(button('Generate Plan'))
    const output = results()
    expect(await output.findByText(/Anuphet/)).toBeInTheDocument()
    await user.click(output.getByRole('tab', { name: 'Loops' }))
    const rows = output.getAllByRole('row')
    expect(within(rows[1]!).getAllByRole('cell')[3]).toHaveTextContent('4')
    await user.click(output.getByRole('tab', { name: 'Stages' }))
    expect(output.getByText(/Anuphet/)).toBeInTheDocument()
    expect(output.getByText(/Example Atlas \(1\)/)).toBeInTheDocument()
  })
  it('shows an honest empty window for a plan with no sessions', async () => {
    const { user } = await setup('empty')
    await user.click(button('Generate Plan'))
    expect(
      await results().findByText('No sessions in this window.')
    ).toBeInTheDocument()
    expect(results().queryByRole('table')).toBeNull()
  })
})

describe('Daily spend', () => {
  it('uses the selected calendar day even across a daylight saving change', () => {
    const sessions = [
      { at: '2026-03-08T02:40:00Z', tokensSpent: 2 },
      { at: '2026-03-08T06:30:00Z', tokensSpent: 3 },
      { at: '2026-03-09T03:30:00Z', tokensSpent: 1 },
      { at: '2026-03-10T13:00:00Z', tokensSpent: 2 }
    ]
    expect(planDays(sessions, 'America/New_York')).toEqual([
      { key: '2026-03-07', tokens: 2, sessions: 1 },
      { key: '2026-03-08', tokens: 4, sessions: 2 },
      { key: '2026-03-09', tokens: 0, sessions: 0 },
      { key: '2026-03-10', tokens: 2, sessions: 1 }
    ])
    expect(planDays(sessions, 'UTC').map((day) => day.tokens)).toEqual([
      5, 1, 2
    ])
    expect(planDays([], 'UTC')).toEqual([])
  })
  it('shows exact daily totals when moving through the entire plan', async () => {
    const { user } = await setup()
    await user.selectOptions(screen.getByLabelText('Time zone'), 'UTC')
    await user.click(button('Generate Plan'))
    const slider = await results().findByRole('slider', {
      name: 'Daily token spend'
    })
    slider.focus()
    fireEvent.change(slider, { target: { value: '1' } })
    expect(slider.getAttribute('aria-valuetext')).toMatch(/16 tokens/)
    fireEvent.change(slider, { target: { value: slider.getAttribute('max') } })
    expect(Number(slider.getAttribute('max'))).toBeGreaterThan(1)
    expect((slider as HTMLInputElement).value).toBe(slider.getAttribute('max'))
  })
})

it('reads saved plans once when rotation mappings are omitted, even after a window or settings change', async () => {
  const { user, requests } = await setup('auto-rotation')
  await archive().findByRole('button', { name: 'Load' })
  await user.click(button('Generate Plan'))
  await user.click(await results().findByRole('radio', { name: '24h' }))
  expect(
    requests.filter((r) => r.url.searchParams.has('season_id'))
  ).toHaveLength(1)
})

it('retains the saved list after manually refreshing a captured snapshot', async () => {
  const { user, requests } = await setup('saved-officer', true)
  await archive().findByRole('button', { name: 'Load' })
  await user.click(button(/Refresh snapshot/i))
  await screen.findByTestId('snapshot-panel')
  expect(await archive().findByRole('button', { name: 'Load' })).toBeEnabled()
  expect(
    requests.filter((r) => r.url.searchParams.has('season_id'))
  ).toHaveLength(2)
})
