import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react'
import { BossPlaybooksClient } from '@/app/(dashboard)/boss-playbooks/BossPlaybooksClient'
import {
  exampleHub,
  library,
  rotations
} from '../../../.storybook/fixtures/boss-playbooks'

vi.mock('next/image', async () => {
  const { createElement } = await import('react')
  return {
    default: ({
      alt,
      src,
      onError
    }: {
      alt: string
      src: string
      onError?: () => void
    }) => createElement('img', { alt, src, onError })
  }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/components/ui/HeroUnitPortrait', () => ({
  HeroUnitPortrait: () => null
}))
vi.mock('@/app/lib/catalogs/heroes', () => ({ useHeroCatalog: () => ({}) }))

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function view(data = exampleHub('member')) {
  return (
    <BossPlaybooksClient
      currentSeasonIndex={1}
      allSeasons={rotations}
      playbooks={library}
      seasonalHub={data}
    />
  )
}
function region(name = 'Magnus the Red') {
  return within(screen.getByRole('region', { name }))
}

it('keeps playbook, performance, map and replay actions reachable for members', async () => {
  render(view())
  const row = region()
  expect(row.getByRole('link', { name: 'Playbook' })).toHaveAttribute(
    'href',
    '/boss-playbooks/magnus'
  )
  expect(row.getByRole('link', { name: 'Boss performance' })).toHaveAttribute(
    'href',
    '/boss?season=112&level=M1'
  )
  expect(row.getByRole('link', { name: /All 4 replays/ })).toHaveAttribute(
    'href',
    '/replays?boss=Magnus&board=EXAMPLE_MAP_C1_15'
  )
  expect(row.queryByRole('button', { name: /instructions/i })).toBeNull()
  expect(row.queryByText(/role set|role missing/i)).toBeNull()
  const board = row.getByRole('button', { name: /Expand Map 1/ })
  fireEvent.click(board)
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText('EXAMPLE_MAP_C1_15')).toBeVisible()
  expect(dialog.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
  fireEvent.click(dialog.getByRole('button', { name: 'Zoom in' }))
  expect(dialog.getByText('150%')).toBeVisible()
  fireEvent.click(dialog.getByRole('button', { name: 'Fit map' }))
  expect(dialog.getByText('100%')).toBeVisible()
  fireEvent.click(dialog.getByRole('button', { name: 'Close map' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})
it('shows the board reference when the image is missing or fails', () => {
  const data = exampleHub('member')
  data.groups[0]!.cards[0]!.sideEncounters[0]!.mapImageUrl = null
  render(view(data))
  const row = region()
  fireEvent.error(row.getByRole('img', { name: /Map 1/ }))
  expect(row.getByText('Map unavailable')).toBeVisible()
  expect(row.getByText('EXAMPLE_MAP_C1_15')).toBeVisible()
  expect(row.queryByRole('button', { name: /Expand Map/ })).toBeNull()
  expect(region('Abraxas').getByText('Map unavailable')).toBeVisible()
})
it('numbers laps consistently across the whole rotation, including a late first appearance and all laps beyond five', () => {
  const data = exampleHub('member')
  for (const group of data.groups)
    for (const card of group.cards)
      for (const item of [card.mainEncounter, ...card.sideEncounters]) {
        if (item.battleMetrics)
          item.battleMetrics.tokensByLoop = [{ loopIndex: 0, tokens: 22 }]
      }
  const metrics = data.groups[0]!.cards[0]!.mainEncounter.battleMetrics!
  metrics.tokensByLoop = [2, 4, 6, 8, 10, 12].map((loopIndex, index) => ({
    loopIndex,
    tokens: index + 1
  }))
  metrics.totalTokens = 21
  metrics.averageDamage = 0
  render(view(data))
  expect(region().getByText('Lap 7')).toBeVisible()
  expect(region().queryByText('Lap 1')).toBeNull()
  expect(region().getByText('0')).toBeVisible()
  expect(region('Abraxas').getByText('Lap 1')).toBeVisible()
})
it('distinguishes missing history from zero, with no invented benchmark or replay', () => {
  render(view(exampleHub('blank')))
  const row = region()
  expect(row.getByText('No attacks recorded')).toBeVisible()
  expect(row.queryByText('Meta Atlas')).toBeNull()
  expect(row.queryByRole('link', { name: /replay/i })).toBeNull()
  expect(row.getByText(/No replays/)).toBeVisible()
})
it('explains a failed read and keeps all edits unavailable', () => {
  render(view(exampleHub('unavailable')))
  expect(screen.getByRole('alert')).toHaveTextContent(/Herald settings/)
  expect(
    screen.queryByRole('button', {
      name: /Edit instructions|Save target|Save Herald/
    })
  ).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})
