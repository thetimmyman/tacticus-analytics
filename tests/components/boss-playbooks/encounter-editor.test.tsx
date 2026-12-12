import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor
} from '@testing-library/react'
import { BossPlaybooksClient } from '@/app/(dashboard)/boss-playbooks/BossPlaybooksClient'
import {
  exampleHub,
  library,
  rotations
} from '../../../.storybook/fixtures/boss-playbooks'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/components/ui/HeroUnitPortrait', () => ({
  HeroUnitPortrait: () => null
}))
vi.mock('@/app/lib/catalogs/heroes', () => ({ useHeroCatalog: () => ({}) }))
vi.mock('next/image', () => ({ default: () => null }))
const responses: { url: string; body: Record<string, unknown> }[] = []
let retry = false
beforeEach(() => {
  retry = false
  responses.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (!init?.method || init.method === 'GET')
        return Response.json({ config: null })
      responses.push({ url, body: JSON.parse(String(init.body)) })
      if (retry)
        return Response.json({ error: 'Example failure' }, { status: 503 })
      return Response.json({ success: true })
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function view(mode = 'officer') {
  return (
    <BossPlaybooksClient
      currentSeasonIndex={1}
      allSeasons={rotations}
      playbooks={library}
      seasonalHub={exampleHub(mode)}
    />
  )
}
const region = (name = 'Magnus the Red') =>
  within(screen.getByRole('region', { name }))
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const start = (mode = 'officer') => {
  render(view(mode))
  click(/Edit instructions for Magnus/)
}
const target = (name = 'Magnus the Red') =>
  region(name).getByLabelText(name + ' target tokens')
const change = (el: HTMLElement, value: string) =>
  fireEvent.change(el, { target: { value } })
const season = () => screen.getByRole('combobox', { name: 'Raid season' })
const save = /Save target tokens for Magnus/
it('rejects partial numbers and guards an unsaved target even when the editor is closed', () => {
  start()
  for (const value of ['2x', '2.3.4', '0', '-5', '2e1', ' ']) {
    change(target(), value)
    expect(button(save)).toBeDisabled()
    fireEvent.keyDown(target(), { key: 'Enter' })
  }
  expect(fetch).not.toHaveBeenCalled()
  expect(region().getByRole('alert')).toHaveTextContent(/greater than zero/)
  change(target(), '1.5')
  click('Decrease target tokens for Magnus the Red')
  expect(target()).toHaveValue('0.5')
  expect(button('Decrease target tokens for Magnus the Red')).toBeDisabled()
  click('Increase target tokens for Magnus the Red')
  click('Increase target tokens for Magnus the Red')
  expect(target()).toHaveValue('2.5')
  click(/Hide instructions for Magnus/)
  click('Next encounter')
  click('Keep editing')
  click(/Edit instructions for Magnus/)
  expect(target()).toHaveValue('2.5')
  expect(region().getByRole('link', { name: 'Playbook' })).toHaveAttribute(
    'target',
    '_blank'
  )
  fireEvent.change(season(), { target: { value: '112' } })
  expect(target()).toHaveValue('2.5')
  click('Reset target')
  expect(target()).toHaveValue('14')
  expect(screen.queryByText('Unsaved season edits')).toBeNull()
})
it('preserves a failed target, retries only that write and updates both the summary and the cached boss', async () => {
  start('targets-only')
  expect(screen.queryByText('Main roles')).toBeNull()
  expect(screen.queryByText(/Herald message/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Save Herald' })).toBeNull()
  retry = true
  change(target(), '1.75')
  click(save)
  expect(await region().findByRole('alert')).toHaveTextContent(/target/i)
  expect(target()).toHaveValue('1.75')
  retry = false
  click(save)
  expect(await region().findByText('1.75 tokens')).toBeVisible()
  expect(responses).toHaveLength(2)
  expect(responses[1]).toEqual({
    url: '/api/boss-assignments/target-tokens',
    body: {
      boss_name: 'Magnus',
      rarity: 'Mythic',
      set: 1,
      encounter_id: 0,
      target_tokens: 1.75,
      season_number: '112'
    }
  })
  await waitFor(() =>
    expect(screen.queryByText('Unsaved season edits')).toBeNull()
  )
  click('Next encounter')
  click('Previous encounter')
  expect(region().getByText('1.75 tokens')).toBeVisible()
})
it('does not clear skip or write Herald while saving a target on a skipped prime', async () => {
  render(view())
  click('Edit instructions for Thaumachus')
  change(target('Thaumachus'), '3.5')
  fireEvent.keyDown(target('Thaumachus'), { key: 'Enter' })
  expect(await region('Thaumachus').findByText('3.5 tokens')).toBeVisible()
  expect(region('Thaumachus').getByText('Skipped')).toBeVisible()
  expect(responses).toHaveLength(1)
  expect(responses[0]?.body).toMatchObject({
    target_tokens: 3.5,
    encounter_id: 2
  })
  expect(responses[0]?.body).not.toHaveProperty('skip')
  expect(responses[0]?.body).not.toHaveProperty('notes')
})
it('keeps note removal explicit, rejects incomplete custom URLs and lets officers retry without submitting a target', async () => {
  start()
  expect(screen.queryByRole('button', { name: 'Tactics narrative' })).toBeNull()
  click('Custom links')
  const url = screen.getByLabelText('Custom link 1 URL')
  change(url, 'not a link')
  expect(url).toHaveAttribute('aria-invalid', 'true')
  expect(button('Save Herald')).toBeDisabled()
  expect(fetch).not.toHaveBeenCalled()
  change(url, 'https://example.org/guide')
  change(target(), '11.5')
  retry = true
  click('Save Herald')
  expect(await screen.findByText(/Could not save Herald/)).toBeVisible()
  expect(url).toHaveValue('https://example.org/guide')
  retry = false
  click('Save Herald')
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Save Herald' })).toBeNull()
  )
  expect(screen.getByText('Unsaved season edits')).toBeVisible()
  expect(target()).toHaveValue('11.5')
  expect(responses.some((r) => r.url.includes('target-tokens'))).toBe(false)
  const row = responses.find((r) => r.body.boss_id === 'Magnus-0')
  expect(row?.body.extra_links).toContainEqual({
    label: 'Custom Link',
    url: 'https://example.org/guide'
  })
  click('Reset target')
  expect(screen.queryByText('Unsaved season edits')).toBeNull()
})
it('keeps pending changes when an officer aborts a boss switch', () => {
  start()
  click('Playbook link')
  click('Next encounter')
  click('Keep editing')
  expect(button('Playbook link')).toHaveAttribute('aria-pressed', 'true')
  click('Next encounter')
  click('Discard changes')
  expect(
    region('Mortarion').getByRole('heading', { name: 'Mortarion' })
  ).toBeVisible()
  expect(screen.queryByText('Unsaved season edits')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

it('blocks a switch during a target write and releases the picker once it settles', async () => {
  let finish!: (res: Response) => void
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve
        })
    )
  )
  start()
  change(target(), '8')
  click(save)
  expect(season()).toBeDisabled()
  click('Next encounter')
  expect(target()).toHaveValue('8')
  expect(screen.queryByRole('dialog')).toBeNull()
  finish(Response.json({ success: true }))
  await waitFor(() => expect(season()).toBeEnabled())
  expect(region().getByText('8 tokens')).toBeVisible()
  click('Next encounter')
  expect(
    region('Mortarion').getByRole('heading', { name: 'Mortarion' })
  ).toBeVisible()
})
