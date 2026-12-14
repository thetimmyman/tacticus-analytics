import { afterEach, expect, it, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { useState } from 'react'
import { BossPlaybooksClient } from '@/app/(dashboard)/boss-playbooks/BossPlaybooksClient'
import type {
  SeasonalBossCardData,
  SeasonalBossHubData
} from '@/app/(dashboard)/boss-playbooks/seasonal-hub-utils'
import { encounterSectionId } from '@/app/(dashboard)/boss-playbooks/components/seasonal-hub/message-state'
import {
  exampleHub,
  library,
  rotations
} from '../../../.storybook/fixtures/boss-playbooks'

vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock(
  '@/app/(dashboard)/boss-playbooks/components/seasonal-hub/OpsPanel',
  () => ({
    OpsPanel: ({
      card,
      data,
      onDirtyChange
    }: {
      card: SeasonalBossCardData
      data: SeasonalBossHubData
      onDirtyChange: (value: boolean) => void
    }) => {
      const [draft, setDraft] = useState('')
      return (
        <>
          <h3 tabIndex={-1} id={encounterSectionId(card.key)}>
            {data.seasonNumber} · {card.bossName}
          </h3>
          {card.sideEncounters.map((side) => (
            <h4
              tabIndex={-1}
              key={side.key}
              id={encounterSectionId(card.key, side.key)}
            >
              {side.bossName}
            </h4>
          ))}
          <input
            aria-label="Draft"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              onDirtyChange(!!e.target.value)
            }}
          />
        </>
      )
    }
  })
)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function view(hub: SeasonalBossHubData | null = exampleHub()) {
  return (
    <BossPlaybooksClient
      currentSeasonIndex={1}
      allSeasons={rotations}
      playbooks={library}
      seasonalHub={hub}
    />
  )
}
const season = () => screen.getByRole('combobox', { name: 'Raid season' })
const change = (seasonNumber: number) =>
  fireEvent.change(season(), { target: { value: String(seasonNumber) } })
const draft = () => screen.getByLabelText('Draft')
const edit = () => fireEvent.change(draft(), { target: { value: 'Save this' } })
const button = (name: string) => screen.getByRole('button', { name })
const switchTo = (name: string) =>
  fireEvent.click(screen.getByRole('tab', { name }))

it('keeps the draft while browsing, opens guides separately during edits, and preserves library filters', () => {
  render(view())
  edit()
  switchTo('All playbooks')
  const query = screen.getByRole('searchbox', { name: 'Search playbooks' })
  fireEvent.change(query, { target: { value: '  el’jönson ' } })
  const guide = screen.getByRole('link', { name: /Lion El'Jonson/ })
  expect(guide).toHaveAttribute('href', '/boss-playbooks/lion')
  expect(guide).toHaveAttribute('target', '_blank')
  switchTo('Season')
  expect(draft()).toHaveValue('Save this')
  switchTo('All playbooks')
  expect(query).toHaveValue('  el’jönson ')
  fireEvent.change(screen.getByLabelText('Season configuration'), {
    target: { value: 'example-two' }
  })
  expect(screen.queryAllByRole('link')).toHaveLength(0)
  fireEvent.click(button('Reset'))
  expect(screen.getAllByRole('link')).toHaveLength(library.bosses.length)
  expect(query).toHaveFocus()
})
it('supports library-only visits, rotation aliases, faction, strain and punctuation', () => {
  render(view(null))
  expect(screen.queryByRole('tablist')).toBeNull()
  const query = screen.getByRole('searchbox', { name: 'Search playbooks' })
  for (const [search, count] of [
    ['  T’au ', 1],
    ['kronos', 2],
    ['  thousand   sons ', 1],
    ['screamer killer', 1],
    ['  ', 16]
  ] as const) {
    fireEvent.change(query, { target: { value: search } })
    expect(screen.getAllByRole('link')).toHaveLength(count)
  }
  fireEvent.change(screen.getByLabelText('Season configuration'), {
    target: { value: 'example-one' }
  })
  expect(
    screen.getByRole('link', { name: /Belisarius Cawl/ })
  ).not.toHaveAttribute('target')
})
it('supports named side jumps, including skipped sides, without discarding same-boss edits', async () => {
  render(view())
  edit()
  fireEvent.click(screen.getByRole('button', { name: /Find encounter/ }))
  const chooser = within(screen.getByRole('dialog'))
  fireEvent.change(chooser.getByRole('searchbox'), {
    target: { value: '  THAUMACHUS ' }
  })
  expect(chooser.queryByText('Mortarion')).toBeNull()
  fireEvent.click(chooser.getByRole('button', { name: /Thaumachus.*Skipped/i }))
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Thaumachus' })).toHaveFocus()
  )
  expect(draft()).toHaveValue('Save this')
  expect(screen.queryByRole('dialog')).toBeNull()
})
it('keeps an edited second boss on reselection and requires explicit discard for a different one', () => {
  render(view())
  fireEvent.click(button('Next encounter'))
  edit()
  change(112)
  expect(screen.getByText('112 · Mortarion')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(button('Previous encounter'))
  fireEvent.click(button('Keep editing'))
  expect(draft()).toHaveValue('Save this')
  fireEvent.click(button('Previous encounter'))
  fireEvent.click(button('Discard changes'))
  expect(screen.getByText('112 · Magnus the Red')).toBeInTheDocument()
  expect(draft()).toHaveValue('')
})
it('lets an officer retry, visit an empty season and return to the cached one', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ hub: exampleHub('empty', 115) }))
  vi.stubGlobal('fetch', fetcher)
  render(view())
  expect(screen.getByRole('option', { name: /116/ })).toBeDisabled()
  change(115)
  expect(await screen.findByRole('alert')).toHaveTextContent('115')
  expect(season()).toHaveValue('112')
  fireEvent.click(button('Retry'))
  expect(
    await screen.findByText(/No encounters for season 115/)
  ).toBeInTheDocument()
  change(112)
  expect(screen.getByText('112 · Magnus the Red')).toBeInTheDocument()
  expect(fetcher).toHaveBeenCalledTimes(2)
})
function pendingSeason() {
  let finish!: (response: Response) => void
  const queued = new Promise<Response>((resolve) => {
    finish = resolve
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(() => queued)
  )
  return () =>
    act(async () => {
      finish(Response.json({ hub: exampleHub('officer', 113) }))
      await queued
    })
}
it('also guards edits started while a new season is loading', async () => {
  const finish = pendingSeason()
  render(view())
  change(113)
  edit()
  await finish()
  expect(screen.getByRole('dialog')).toHaveTextContent('113')
  fireEvent.click(button('Keep editing'))
  expect(season()).toHaveValue('112')
  expect(draft()).toHaveValue('Save this')
  change(113)
  fireEvent.click(button('Discard changes'))
  expect(screen.getByText('113 · Magnus the Red')).toBeInTheDocument()
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('does not let an old season request overrule the latest encounter choice', async () => {
  const finish = pendingSeason()
  render(view())
  change(113)
  fireEvent.click(button('Next encounter'))
  await finish()
  expect(screen.getByText('112 · Mortarion')).toBeInTheDocument()
  expect(season()).toHaveValue('112')
})
it('invalidates prior season data and drafts on a guild change', async () => {
  const finish = pendingSeason()
  const { rerender } = render(view())
  change(113)
  edit()
  rerender(view({ ...exampleHub('member'), guildCode: 'OTHER' }))
  await finish()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(draft()).toHaveValue('')
  expect(season()).toHaveValue('112')
})

it('does not request an unavailable or missing season when the selector changes', () => {
  const load = vi.fn().mockResolvedValue(Response.json({}, { status: 404 }))
  vi.stubGlobal('fetch', load)
  render(view())
  change(116)
  change(999)
  expect(load).not.toHaveBeenCalled()
  expect(season()).toHaveValue('112')
})
