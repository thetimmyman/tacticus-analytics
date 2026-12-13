import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { it, expect, afterEach, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import WarLayoutClient from '@/app/(dashboard)/wars/_components/WarLayoutClient'
import WarSummaryClient from '@/app/(dashboard)/wars/[warId]/WarSummaryClient'
import { resolveOutcome } from '@/app/(dashboard)/wars/[warId]/board/board-utils'
import {
  exampleWar,
  warDetailReads
} from '../../../.storybook/fixtures/war-detail'

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('season=112')
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function show(scene: string) {
  const read = warDetailReads(scene)
  const fetch = vi.fn(async (url: string) =>
    read(new URL(url, 'https://example.org'))
  )
  vi.stubGlobal('fetch', fetch)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  })
  render(
    <QueryClientProvider client={client}>
      <WarLayoutClient warId="example-war">
        <WarSummaryClient warId="example-war" />
      </WarLayoutClient>
    </QueryClientProvider>
  )
  return fetch
}
it('shows the official score once and distinguishes recorded points and both sides’ perfect hits', async () => {
  const requests = show('final')
  await screen.findByText('Victory')
  await screen.findByText('Recorded battles')
  expect(screen.getAllByText('48,210')).toHaveLength(1)
  expect(screen.getByText('43,680')).toBeVisible()
  expect(screen.getByText('Perfect hits · both sides')).toBeVisible()
  expect(screen.getByText('46.4% held')).toBeVisible()
  const armoury = screen.getByText('Armoury')
  expect(armoury.querySelector('img')).toHaveAttribute(
    'src',
    expect.stringContaining('armoury.png')
  )
  expect(screen.getByRole('link', { name: 'View board' })).toHaveAttribute(
    'href',
    '/wars/example-war/board?season=112'
  )
  expect(requests).toHaveBeenCalledTimes(3)
})
it('keeps missing official scores, dates, and outcomes out of calculations', async () => {
  show('missing')
  await screen.findByText('Result pending')
  expect(screen.queryByText('Draw')).toBeNull()
  expect(screen.queryByText(/invalid date|leading by|behind by/i)).toBeNull()
  expect(resolveOutcome(exampleWar('missing'))).toBe('pending')
})
it('shows preparation and empty stats without implying a tie or zero success rate', async () => {
  show('preparation')
  await screen.findByText('Preparation')
  await screen.findByText('No battles recorded yet')
  expect(screen.getByText('Opponent pending')).toBeVisible()
  expect(screen.queryByText('0%')).toBeNull()
  expect(screen.queryByText('Tied')).toBeNull()
})
it.each([
  ['retry', 'Retry match', 'Victory'],
  ['stats-error', 'Retry battles', '43,680'],
  ['zones-error', 'Retry zones', 'Zone activity']
])('recovers only the interrupted %s request', async (scene, button, after) => {
  const requests = show(scene!)
  fireEvent.click(await screen.findByRole('button', { name: button }))
  await screen.findByText(after!)
  expect(requests).toHaveBeenCalledTimes(4)
})
it('stops reporting a live lead while waiting for a final result', async () => {
  show('pending')
  expect(await screen.findByText('Awaiting result')).toBeVisible()
  expect(screen.queryByText(/Leading by/)).toBeNull()
})
it('keeps a missing defense sample separate from a zero hold rate', async () => {
  show('no-defense')
  expect(await screen.findByText('No attempts')).toBeVisible()
  expect(screen.getByText('75% captured')).toBeVisible()
  expect(screen.queryByText(/% held/)).toBeNull()
  expect(screen.queryByLabelText('Defense hold rate')).toBeNull()
})
