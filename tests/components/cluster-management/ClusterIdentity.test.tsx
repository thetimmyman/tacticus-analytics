import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ClusterIdentityManager from '@/app/(dashboard)/leaderboards/components/ClusterIdentityManager'
import {
  clusterIdentityDraft,
  identityChanges,
  identityErrors,
  publicLink
} from '@/app/(dashboard)/leaderboards/components/cluster-management/identity'
import { exampleCluster } from '../../../.storybook/fixtures/cluster-management'
import { ToastProvider } from '@/app/hooks/useToast'

const { load, save } = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }))
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ single: load }) }) }),
    rpc: save
  })
}))
const identity = { ...exampleCluster, website_url: 'https://example.org' }
beforeEach(() => {
  load.mockReset().mockResolvedValue({ data: identity, error: null })
  save.mockReset().mockResolvedValue({ error: null })
})
afterEach(() => cleanup())
const view = (admin = true, code = 'EX') => (
  <ToastProvider>
    <ClusterIdentityManager isAdmin={admin} clusterCode={code} />
  </ToastProvider>
)
const button = (name: string) => screen.getByRole('button', { name })
const input = (name: string) => screen.getByLabelText(name)
const type = (name: string, value: string) =>
  fireEvent.change(input(name), { target: { value } })
const edit = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'Edit identity' }))

it('normalizes edits and only sends touched fields including cleared optional links', () => {
  const before = clusterIdentityDraft(identity)
  const draft = {
    ...before,
    short_name: ' SC ',
    website_url: '',
    tagline: '  Revised  '
  }
  expect(identityChanges(before, draft)).toEqual({
    tagline: 'Revised',
    website_url: ''
  })
  expect(identityErrors(before, draft)).toEqual({})
})
it('keeps existing incomplete values out of unrelated updates', () => {
  const before = clusterIdentityDraft({
    ...identity,
    time_zone: 'Earlier place',
    website_url: 'partial',
    primary_color: null
  })
  const draft = { ...before, description: 'Longer review' }
  expect(identityChanges(before, draft)).toEqual({
    description: 'Longer review'
  })
  expect(identityErrors(before, draft)).toEqual({})
})
it('requires full web links, real time zones, a name and six-digit colors', () => {
  const before = clusterIdentityDraft(identity)
  const draft = {
    ...before,
    display_name: ' ',
    time_zone: 'Nowhere/Example',
    website_url: 'example',
    primary_color: '#zz',
    discord_invite_url: 'not a link'
  }
  expect(Object.keys(identityErrors(before, draft)).sort()).toEqual([
    'discord_invite_url',
    'display_name',
    'primary_color',
    'time_zone',
    'website_url'
  ])
  expect(publicLink('mailto:hello@example.org')).toBeNull()
  expect(publicLink('https://example.org/community')).toBe(
    'https://example.org/community'
  )
})
it('keeps edits local while previewing and sends only the changed field', async () => {
  render(view())
  await edit()
  type('Display name', '  Dawn Company ')
  expect(screen.getByRole('heading', { name: 'Dawn Company' })).toBeVisible()
  expect(save).not.toHaveBeenCalled()
  fireEvent.click(button('Save changes'))
  await screen.findByRole('button', { name: 'Edit identity' })
  expect(save).toHaveBeenCalledWith('update_cluster_identity', {
    p_cluster_id: identity.id,
    p_updates: { display_name: 'Dawn Company' }
  })
})
it('protects drafts, gives an error next to a field and discards explicitly', async () => {
  render(view())
  await edit()
  type('Time zone', 'no such place')
  expect(input('Time zone')).toHaveAttribute('aria-invalid', 'true')
  expect(button('Save changes')).toBeDisabled()
  fireEvent.click(button('Cancel'))
  fireEvent.click(button('Keep editing'))
  expect(input('Time zone')).toHaveValue('no such place')
  fireEvent.click(button('Cancel'))
  fireEvent.click(button('Discard changes'))
  expect(button('Edit identity')).toBeVisible()
  expect(save).not.toHaveBeenCalled()
})
it('recovers from interrupted reads and saves without losing the draft', async () => {
  load.mockResolvedValueOnce({
    data: null,
    error: { message: 'Example interruption' }
  })
  save.mockResolvedValueOnce({ error: { message: 'Example interruption' } })
  render(view())
  fireEvent.click(await screen.findByRole('button', { name: 'Retry identity' }))
  await edit()
  type('Tagline', 'Draft line')
  fireEvent.click(button('Save changes'))
  await screen.findByRole('alert')
  expect(input('Tagline')).toHaveValue('Draft line')
  fireEvent.click(button('Save changes'))
  await screen.findByRole('button', { name: 'Edit identity' })
  expect(save).toHaveBeenCalledTimes(2)
})
it('does not show the previous identity or a failed draft after a scope change', async () => {
  const ui = render(view())
  await edit()
  type('Tagline', 'Draft line')
  load.mockResolvedValueOnce({
    data: {
      ...identity,
      cluster_code: 'OTHER',
      display_name: 'Second Example'
    },
    error: null
  })
  ui.rerender(view(false, 'OTHER'))
  await waitFor(() =>
    expect(
      screen.getByRole('heading', { name: 'Second Example' })
    ).toBeVisible()
  )
  expect(screen.queryByRole('button', { name: 'Edit identity' })).toBeNull()
  expect(screen.queryByText('Draft line')).toBeNull()
})
