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
import { BossPlaybookDetail } from '@/app/(dashboard)/boss-playbooks/[bossId]/BossPlaybookDetail'
import { library } from '../../../.storybook/fixtures/boss-playbooks'
import { guideApi, guideTeams } from '../../../.storybook/fixtures/boss-guide'

vi.mock('@/app/hooks/useMetaTeams', () => ({
  useMetaTeams: () => ({
    metaTeams: guideTeams.map((team) => ({ ...team })),
    loading: false,
    error: null
  })
}))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/components/TeamCompositionDisplay', () => ({
  default: () => null
}))
vi.mock('@/app/lib/catalogs', () => ({
  useHeroCatalog: () => ({ data: undefined })
}))
vi.mock('next/image', () => ({ default: () => null }))

const boss = library.bosses.find((item) => item.id === 'magnus')!
let respond = guideApi('officer')
const sent: Record<string, unknown>[] = []
beforeEach(() => {
  respond = guideApi('officer')
  sent.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, options?: RequestInit) => {
      if (options?.method === 'POST')
        sent.push(JSON.parse(String(options.body)))
      return respond(new URL(input, 'https://example.org'), options)
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const field = (label: string) => screen.getByLabelText(label)
const change = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const scope = (name: string) =>
  fireEvent.click(screen.getByRole('radio', { name }))
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
const view = (canEdit = true) => {
  const result = render(<BossPlaybookDetail canEdit={canEdit} boss={boss} />)
  tab('Requirements')
  return result
}
const edit = async (label: string) =>
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Edit ' + label + ' requirements'
    })
  )

it('renders a single member view with all unit minimums and no writing controls', async () => {
  view(false)
  expect(await screen.findByText(/Open with the marked squad/)).toBeVisible()
  expect(screen.getAllByText(/Try the same formation/)).toHaveLength(2)
  expect(screen.getAllByText(/Prioritize the active ability/)).toHaveLength(3)
  expect(screen.getAllByText('Legendary').length).toBeGreaterThan(0)
  expect(
    screen.queryByRole('button', {
      name: /Edit .* requirements|Set requirements/
    })
  ).toBeNull()
})
it('opens the requested version, leaves the other one untouched and keeps active edits through tab visits', async () => {
  const result = view()
  await edit('Melee cluster')
  expect((field('Team notes') as HTMLTextAreaElement).value).toContain(
    'same formation'
  )
  expect(screen.getByRole('radio', { name: 'Cluster' })).toHaveAttribute(
    'aria-checked',
    'true'
  )
  change('Team notes', 'Cluster only')
  change('Active', '')
  change('Passive', '0')
  change('Rank', 'Gold I')
  change('Stars', '14')
  tab('Teams')
  await screen.findByRole('button', { name: 'M2' })
  click('L4')
  await screen.findByRole('heading', { name: 'Stage L4' })
  result.rerender(<BossPlaybookDetail boss={boss} canEdit />)
  tab('Requirements')
  expect(field('Team notes')).toHaveValue('Cluster only')
  click('Save cluster requirements')
  expect(
    await screen.findByText('Cluster only', { selector: 'p' })
  ).toBeVisible()
  expect(screen.getByText(/Open with the marked squad/)).toBeVisible()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({
    meta_team_id: guideTeams[0]!.id,
    expected_scope: 'cluster',
    guild_specific: false,
    overall_notes: 'Cluster only'
  })
  const [hero] = sent[0]!.hero_requirements as Record<string, unknown>[]
  expect(hero).toMatchObject({
    min_rank_index: 12,
    min_rank: 'Gold I',
    min_stars: 14,
    min_ability_active: null,
    min_ability_passive: 0
  })
  expect(hero).not.toHaveProperty('_id')
})
it('requires an explicit discard before a team, scope or cancel action replaces a changed draft', async () => {
  view()
  await edit('Melee guild')
  change('Team notes', 'Not ready')
  scope('Cluster')
  expect(screen.getByRole('dialog')).toHaveTextContent(/Melee/)
  click('Keep editing')
  expect(field('Team notes')).toHaveValue('Not ready')
  expect(screen.getByRole('radio', { name: 'Guild' })).toHaveAttribute(
    'aria-checked',
    'true'
  )
  change('Meta team', guideTeams[1]!.id)
  click('Keep editing')
  expect(field('Meta team')).toHaveValue(guideTeams[0]!.id)
  scope('Cluster')
  click('Discard changes')
  expect((field('Team notes') as HTMLTextAreaElement).value).toContain(
    'same formation'
  )
  change('Team notes', 'Still here')
  click('Cancel')
  click('Keep editing')
  expect(field('Team notes')).toHaveValue('Still here')
  click('Cancel')
  click('Discard changes')
  expect(screen.queryByLabelText('Team notes')).toBeNull()
  expect(sent).toHaveLength(0)
})
it('rejects partial or duplicate values and keeps the exact form after a refused save', async () => {
  respond = guideApi('failed-save')
  view()
  await edit('Melee guild')
  change('Team notes', 'Retry the same draft')
  change('Stars', '4.5')
  expect(button('Save guild requirements')).toBeDisabled()
  change('Stars', '6')
  change('Mythic', '5')
  expect(button('Save guild requirements')).toBeDisabled()
  change('Mythic', '')
  change('Hero name', '  calgar ')
  expect(button('Save guild requirements')).toBeDisabled()
  expect(screen.getAllByText(/already in this team/i)).toHaveLength(2)
  expect(field('Hero name')).toHaveAttribute('aria-invalid', 'true')
  change('Hero name', 'Bellator')
  click('Save guild requirements')
  expect(await screen.findByRole('alert')).toHaveTextContent(/save/i)
  expect(field('Team notes')).toHaveValue('Retry the same draft')
  click('Save guild requirements')
  await screen.findByText('Retry the same draft', { selector: 'p' })
  expect(sent).toHaveLength(2)
  expect(sent[0]).toEqual(sent[1])
  expect(sent[1]).toMatchObject({
    guild_specific: true,
    expected_scope: 'guild'
  })
})
it('adds only missing stage heroes, preserves manual minimums and blocks a second save while awaiting the first', async () => {
  const api = respond
  let complete!: () => void
  respond = (url, options) =>
    options?.method === 'POST'
      ? new Promise((resolve) => {
          complete = async () => resolve(await api(url, options))
        })
      : api(url, options)
  view()
  await screen.findByRole('button', { name: 'Set requirements' })
  click('Set requirements')
  change('Meta team', guideTeams[2]!.id)
  change('Active', '48')
  click('Add from M2')
  expect(screen.queryByRole('button', { name: 'Add from M1' })).toBeNull()
  change('Team notes', 'New team')
  click('Save cluster requirements')
  expect(button('Saving…')).toBeDisabled()
  expect(field('Team notes')).toBeDisabled()
  expect(button('Cancel')).toBeDisabled()
  await act(async () => {
    complete()
  })
  await screen.findByText('New team', { selector: 'p' })
  expect(sent).toHaveLength(1)
  const heroes = sent[0]!.hero_requirements as Record<string, unknown>[]
  expect(heroes).toHaveLength(5)
  expect(heroes[0]).toMatchObject({ min_ability_active: 48 })
})
it('distinguishes an unavailable list from an empty one and saves the first unit only after naming it', async () => {
  respond = guideApi('retry')
  view()
  await screen.findByRole('button', { name: 'Retry requirements' })
  expect(screen.queryByRole('button', { name: 'Set requirements' })).toBeNull()
  click('Retry requirements')
  await edit('Psychic cluster')
  click('Add hero')
  expect(button('Save cluster requirements')).toBeDisabled()
  change('Hero name', 'Aethana')
  click('Save cluster requirements')
  await waitFor(() => expect(screen.queryByLabelText('Team notes')).toBeNull())
  expect(sent).toHaveLength(1)
})
it('keeps the shared entry and a separate guild version when adding a local override', async () => {
  view()
  await edit('Psychic cluster')
  scope('Guild')
  expect(field('Team notes')).toHaveValue('')
  change('Team notes', 'Only for our guild')
  click('Save guild requirements')
  await screen.findByText('Only for our guild', { selector: 'p' })
  expect(
    within(screen.getByRole('tabpanel')).getAllByText(/same formation/)
  ).toHaveLength(2)
  expect(sent[0]).toMatchObject({
    expected_scope: 'guild',
    meta_team_id: guideTeams[1]!.id
  })
})

it('keeps the first team visible when the editor switches and saves another one in the same scope', async () => {
  view()
  await edit('Melee cluster')
  change('Meta team', guideTeams[1]!.id)
  change('Team notes', 'Second team in this scope')
  click('Save cluster requirements')
  await screen.findByText('Second team in this scope', { selector: 'p' })
  expect(button('Edit Melee cluster requirements')).toBeVisible()
  expect(button('Edit Melee guild requirements')).toBeVisible()
  expect(button('Edit Psychic cluster requirements')).toBeVisible()
})

it('makes a changed destination visible, keeps the user’s text and retains navigation access', async () => {
  const api = respond
  respond = async (url, options) =>
    options?.method === 'POST'
      ? Response.json({ error: 'Changed' }, { status: 409 })
      : api(url, options)
  view()
  await edit('Melee guild')
  change('Team notes', 'Recover me')
  expect(screen.getByRole('link', { name: 'All playbooks' })).toHaveAttribute(
    'target',
    '_blank'
  )
  click('Save guild requirements')
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /destination changed/i
  )
  expect(field('Team notes')).toHaveValue('Recover me')
})

it('collapses all hero fields and reopens a row without dropping changes', async () => {
  view()
  await edit('Melee guild')
  change('Active', '35')
  click(/Bellator.*Collapse minimums/i)
  expect(screen.queryByLabelText('Active')).toBeNull()
  click(/Bellator.*Edit minimums/i)
  expect(field('Active')).toHaveValue('35')
})
