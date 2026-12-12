/** @vitest-environment happy-dom */
import { render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import SeasonPlannerClient from '@/app/(dashboard)/boss-assignments/season-planner/SeasonPlannerClient'
import type { StrategyRequestBody } from '@/app/(dashboard)/boss-assignments/season-planner/planner-types'
import {
  planningApi,
  rotations,
  seasonConfigs
} from '../../../.storybook/fixtures/season-planning'
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/components/ui/HeroUnitPortrait', () => ({
  HeroUnitPortrait: () => null
}))
vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({ labelFor: (name: string) => name })
}))
afterEach(() => vi.unstubAllGlobals())
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const field = (name: string) => screen.getByLabelText(name)
async function setup(scene = 'officer') {
  const respond = planningApi(scene)
  const comparisons: StrategyRequestBody[] = []
  vi.stubGlobal('fetch', async (raw: string, init?: RequestInit) => {
    const url = new URL(raw, 'https://example.test')
    if (url.pathname.endsWith('/roster-strategy'))
      comparisons.push(JSON.parse(String(init?.body)))
    return respond(url, init?.method ?? 'GET', init)
  })
  const user = userEvent.setup()
  render(
    <SeasonPlannerClient
      canEdit
      initialSeason="112"
      initialConfigId="example-first"
      liveConfigId="example-first"
      allSeasons={rotations}
      currentSeasonIndex={1}
      seasonConfigResolutions={seasonConfigs}
    />
  )
  await waitFor(() => expect(button('Load Roster')).toBeEnabled())
  return { user, comparisons }
}
describe('Roster strategy', () => {
  it('keeps both members selected on a failed comparison and retries the exact swap', async () => {
    const { user, comparisons } = await setup('swap-error')
    await user.click(button('Load Roster'))
    await user.selectOptions(field('Current guild member'), 'example-member-1')
    await user.selectOptions(field('Incoming guild'), 'EXAMPLE-B')
    await user.selectOptions(
      field('Incoming cluster member'),
      'other-example-2'
    )
    await user.click(button('Simulate Swap'))
    expect(await screen.findByRole('alert')).toHaveTextContent('interrupted')
    expect(field('Current guild member')).toHaveValue('example-member-1')
    expect(field('Incoming guild')).toHaveValue('EXAMPLE-B')
    expect(field('Incoming cluster member')).toHaveValue('other-example-2')
    await user.click(button('Simulate Swap'))
    expect(await screen.findByText('Combined')).toBeVisible()
    expect(comparisons).toHaveLength(3)
    expect(comparisons[1]).toEqual(comparisons[2])
    expect(comparisons[2]?.swap).toEqual({
      outgoing_player_id: 'example-member-1',
      incoming_player_id: 'other-example-2'
    })
  })
  it('shows the aggregate rate supplied by the engine, with the two component changes and no raw guild codes', async () => {
    const { user } = await setup()
    await user.click(button('Load Roster'))
    expect(screen.queryByText(/EXAMPLE-GROUP/)).not.toBeInTheDocument()
    await user.click(button('Simulate Swap'))
    const table = within(
      await screen.findByRole('table', { name: 'Projected changes' })
    )
    const rate = table.getByRole('row', { name: /damage per token/i })
    expect(
      within(rate)
        .getAllByRole('cell')
        .map((n) => n.textContent)
    ).toEqual(['+8,000', '-1,500', '+3,250'])
    await user.selectOptions(
      field('Incoming cluster member'),
      'other-example-1'
    )
    expect(
      screen.queryByRole('table', { name: 'Projected changes' })
    ).toBeNull()
  })
  it('compares the selected measure on a shared scale while keeping all changes available', async () => {
    const { user } = await setup()
    await user.click(button('Load Roster'))
    await user.click(button('Simulate Swap'))
    const summary = screen.getByRole('status', { name: 'Swap forecast' })
    expect(summary).toHaveTextContent('+3,250 combined')
    expect(summary).toHaveTextContent('383,313 → 391,313')
    expect(summary).toHaveTextContent('383,313 → 381,813')
    await user.selectOptions(field('Compare swap by'), 'bossesDefeated')
    expect(summary).toHaveTextContent('+1 combined')
    expect(summary).toHaveTextContent('10 → 11')
    expect(
      screen.getByRole('table', { name: 'Projected changes' })
    ).toBeVisible()
    await user.click(button('Change pair'))
    expect(screen.getByRole('region', { name: 'Choose members' })).toHaveFocus()
  })
  it('prepares an optimizer suggestion for review without requesting a swap until confirmation', async () => {
    const { user, comparisons } = await setup()
    await user.click(button('Optimize Roster'))
    await user.click(button(/review .*example river/i))
    expect(field('Incoming cluster member')).toHaveValue('other-example-1')
    expect(field('Current guild member')).toHaveValue('example-member-1')
    expect(comparisons).toHaveLength(1)
    expect(comparisons[0]?.swap).toBeUndefined()
    await user.click(button('Simulate Swap'))
    expect(comparisons[1]?.swap).toEqual({
      outgoing_player_id: 'example-member-1',
      incoming_player_id: 'other-example-1'
    })
    expect(await screen.findByText('Combined')).toBeVisible()
  })
  it('keeps recommendations beyond the first forty discoverable and resets pagination when filtering', async () => {
    const { user } = await setup('many-priorities')
    await user.click(button('Load Roster'))
    const search = await screen.findByRole('searchbox', {
      name: 'Find a priority'
    })
    expect(screen.getByText('1–8 of 48')).toBeVisible()
    await user.click(button('Next priorities'))
    expect(screen.getByText('9–16 of 48')).toBeVisible()
    await user.type(search, 'unmatched term')
    expect(screen.getByText(/no matching priorities/i)).toBeVisible()
    await user.click(button('Clear search'))
    expect(screen.getByText('1–8 of 48')).toBeVisible()
    await user.type(search, 'Example Reader 48')
    expect(screen.getByText('Example Reader 48')).toBeVisible()
    expect(screen.getByText('1 of 48')).toBeVisible()
  })
  it('keeps the original baseline and chosen members available after an optimizer failure', async () => {
    const { user } = await setup('optimizer-error')
    await user.click(button('Load Roster'))
    await user.selectOptions(
      field('Incoming cluster member'),
      'other-example-2'
    )
    await user.click(button('Optimize Roster'))
    expect(await screen.findByRole('alert')).toHaveTextContent('interrupted')
    expect(screen.getByText('Baseline projection')).toBeVisible()
    expect(field('Incoming cluster member')).toHaveValue('other-example-2')
    await user.click(button('Optimize Roster'))
    expect(await screen.findByText('Roster optimizer')).toBeVisible()
  })
})

it('returns focus to the failed action for a direct retry', async () => {
  const { user } = await setup('strategy-error')
  await user.click(button('Load Roster'))
  expect(await screen.findByRole('alert')).toHaveTextContent('interrupted')
  expect(button('Load Roster')).toHaveFocus()
  await user.keyboard('{Enter}')
  await waitFor(() => expect(button('Simulate Swap')).toBeEnabled())
})
it('can recover from a no-match query with an actual suggested hero', async () => {
  const { user } = await setup()
  await user.click(button('Load Roster'))
  const search = screen.getByRole('searchbox', { name: 'Find a priority' })
  await user.type(search, 'does not exist')
  await user.click(button('Bellator'))
  expect(search).toHaveValue('Bellator')
  expect(search).toHaveFocus()
  expect(screen.getByText('1 of 3')).toBeVisible()
})
