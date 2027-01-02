import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { BossPlaybookSection } from '@/app/components/boss-performance/BossPlaybookSection'
import { BossPlaybookDetail } from '@/app/(dashboard)/boss-playbooks/[bossId]/BossPlaybookDetail'
import { library } from '../../../.storybook/fixtures/boss-playbooks'
import { guideApi, guideTeams } from '../../../.storybook/fixtures/boss-guide'

vi.mock('@/app/lib/hooks/useFeatureStage', () => ({
  useFeatureStage: () => 'beta'
}))
vi.mock('@/app/hooks/useMetaTeams', () => ({
  useMetaTeams: () => ({ metaTeams: guideTeams, loading: false, error: null })
}))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/components/TeamCompositionDisplay', () => ({
  default: () => null
}))
vi.mock('@/app/components/MultipleCategoryBadges', () => ({
  default: ({ categories }: { categories: string[] }) => (
    <span>{categories.join(', ')}</span>
  )
}))
vi.mock('@/app/components/StarDisplay', () => ({
  StarDisplayFromCount: () => null
}))
vi.mock('@/app/lib/catalogs', () => ({
  useHeroCatalog: () => ({ data: undefined })
}))
vi.mock('next/image', () => ({ default: () => null }))

const boss = library.bosses.find((entry) => entry.id === 'magnus')!
let respond = guideApi('officer')
const calls: string[] = []
beforeEach(() => {
  respond = guideApi('officer')
  calls.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, options?: RequestInit) => {
      calls.push(input)
      return respond(new URL(input, 'https://example.org'), options)
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const view = (canEdit = true) =>
  render(<BossPlaybookDetail boss={boss} canEdit={canEdit} />)
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const teamCalls = () => calls.filter((url) => url.includes('/teams'))

it('loads each default stage once and shares its result with the requirements editor', async () => {
  view()
  await screen.findByText('M2', { exact: true })
  await act(async () => {
    await Promise.resolve()
  })
  expect(teamCalls()).toEqual(['/api/playbooks/magnus/teams'])
  tab('Requirements')
  await screen.findByText(/Open with the marked squad/)
  expect(teamCalls()).toHaveLength(1)
})
it('explains the actual tactic and shows typical damage for each lineup', async () => {
  view(false)
  expect(screen.getByText(boss.coreMechanic)).toBeVisible()
  expect(await screen.findByText('M2', { exact: true })).toBeVisible()
  expect(screen.queryByText(/P90|P75/)).toBeNull()
  expect(screen.getAllByText(/typical/).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/\d+ players/).length).toBeGreaterThan(0)
  expect(screen.getAllByText('Top lineup').length).toBeGreaterThan(0)
  tab('Tactics')
  expect(screen.getByText(boss.threats[0]!.trigger)).toBeVisible()
  expect(screen.getByText(boss.keyThresholds[0]!.impact)).toBeVisible()
  tab('Maps')
  expect(
    await screen.findByRole('button', { name: /Expand .* for Abraxas/ })
  ).toBeVisible()
  expect(screen.getByText('Map unavailable')).toBeVisible()
  tab('Teams')
  expect(screen.getByRole('button', { name: 'M2' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
})
it('fetches only missing stages and ignores a response that arrives after reset', async () => {
  const api = respond
  let resolve!: (value: Response) => void
  respond = (url, options) =>
    url.searchParams.has('rarity_sets')
      ? new Promise<Response>((done) => {
          resolve = done
        })
      : api(url, options)
  view()
  await screen.findByRole('button', { name: 'M2' })
  fireEvent.click(button('L4'))
  await waitFor(() => expect(teamCalls()).toHaveLength(2))
  expect(teamCalls()[1]).toContain('rarity_sets=L4')
  fireEvent.click(button('Reset stages'))
  await act(async () => {
    resolve(
      await api(
        new URL('https://example.org/api/playbooks/magnus/teams?rarity_sets=L4')
      )
    )
  })
  expect(button('L4')).toHaveAttribute('aria-pressed', 'false')
  expect(screen.queryByRole('heading', { name: /L4/ })).toBeNull()
  expect(teamCalls()).toHaveLength(2)
  fireEvent.click(button('M1'))
  expect(button('M2')).toBeDisabled()
  expect(teamCalls()).toHaveLength(2)
})
it('offers a direct retry instead of reporting an empty team list on failure', async () => {
  respond = guideApi('retry')
  view()
  expect(await screen.findByRole('alert')).toHaveTextContent(/teams/i)
  expect(screen.queryByText(/No teams/)).toBeNull()
  fireEvent.click(button('Retry teams'))
  await screen.findByRole('button', { name: 'M2' })
  tab('Maps')
  await screen.findByRole('alert')
  fireEvent.click(button('Retry maps'))
  await screen.findByRole('button', { name: /Expand .* for Abraxas/ })
})
it('keeps an empty guide useful for members', async () => {
  respond = guideApi('empty')
  view(false)
  expect(await screen.findByText(/No lineup has enough players/)).toBeVisible()
  tab('Requirements')
  const panel = within(screen.getByRole('tabpanel'))
  expect(await panel.findByText(/No .*requirements/i)).toBeVisible()
  expect(panel.queryByRole('button', { name: /Add|Edit|Set up/ })).toBeNull()
  tab('Maps')
  expect(await screen.findByText(/No maps/)).toBeVisible()
})
it('loads a read-only guide on request from performance, preserves the chosen section and resets on boss change', async () => {
  const { rerender } = render(<BossPlaybookSection displayBossName="Magnus" />)
  expect(calls).toHaveLength(0)
  const expand = () => fireEvent.click(button(/Boss Playbook/))
  expand()
  await screen.findByRole('button', { name: 'M1' })
  expect(screen.getByRole('link', { name: 'Full playbook' })).toHaveAttribute(
    'href',
    '/boss-playbooks/magnus'
  )
  tab('Requirements')
  await screen.findByText(/Open with the marked squad/)
  expect(screen.queryByRole('button', { name: /Add|Edit|Set up/ })).toBeNull()
  expand()
  expect(screen.queryByRole('tab')).toBeNull()
  expand()
  expect(screen.getByRole('tab', { name: 'Requirements' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  expect(teamCalls()).toHaveLength(1)
  rerender(<BossPlaybookSection displayBossName="Mortarion" />)
  expect(screen.queryByText(boss.coreMechanic)).toBeNull()
  expect(button(/Boss Playbook/)).toHaveAttribute('aria-expanded', 'false')
  rerender(<BossPlaybookSection displayBossName="Abraxas" />)
  expect(screen.queryByRole('button')).toBeNull()
})
it('keeps restricted reports closed to playbook data', async () => {
  respond = guideApi('restricted')
  render(<BossPlaybookSection displayBossName="Magnus" />)
  fireEvent.click(button(/Boss Playbook/))
  expect(await screen.findByText(/Playbook access required/)).toBeVisible()
  expect(teamCalls()).toHaveLength(0)
  expect(screen.queryByRole('link')).toBeNull()
})
it('retries unavailable report data without changing the boss', async () => {
  respond = guideApi('report-retry')
  render(<BossPlaybookSection displayBossName="Magnus" />)
  fireEvent.click(button(/Boss Playbook/))
  fireEvent.click(await screen.findByRole('button', { name: 'Retry playbook' }))
  await screen.findByRole('button', { name: 'M2' })
  expect(calls.filter((url) => url === '/api/playbooks/magnus')).toHaveLength(2)
})
