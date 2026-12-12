import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DiscordBotSection } from '@/app/(dashboard)/leaderboards/components/cluster-management/components/DiscordBotSection'
import { useDiscordInvites } from '@/app/(dashboard)/leaderboards/components/cluster-management/hooks/useDiscordInvites'
import { inviteStatus } from '@/app/(dashboard)/leaderboards/components/cluster-management/invite-status'
import type { ClusterInvite } from '@/app/(dashboard)/leaderboards/components/cluster-management/types'

const invite: ClusterInvite = {
  id: 4,
  inviteCode: 'EXAMPLE',
  maxUses: 5,
  currentUses: 3,
  isActive: true,
  createdAt: null,
  expiresAt: null
}
const props = {
  clusterCode: 'EX',
  discordLinks: [
    {
      displayName: 'Iron Guard',
      guildCode: 'FIRST',
      discordLink: null,
      invites: [invite]
    }
  ],
  clusterInvites: [],
  discordLinksLoading: false,
  discordLinksError: null,
  copiedInvite: null,
  generatingInviteFor: null,
  inviteSuccessMessage: null,
  deletingInviteId: null,
  onGenerateInvite: vi.fn().mockResolvedValue(true),
  onDeleteInvite: vi.fn().mockResolvedValue(true),
  onCopyInvite: vi.fn(),
  onRefresh: vi.fn()
}
const view = () => render(<DiscordBotSection {...props} />)
const click = (name: string) =>
  fireEvent.click(screen.getAllByRole('button', { name })[0]!)
const dialog = () => within(screen.getByRole('dialog'))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})
it('distinguishes an expired, exhausted, malformed and disabled code from one still available', () => {
  const now = Date.parse('2026-05-01')
  expect(inviteStatus(invite, now)).toBe('Active')
  expect(inviteStatus({ ...invite, expiresAt: '2026-04-30' }, now)).toBe(
    'Expired'
  )
  expect(inviteStatus({ ...invite, currentUses: 5 }, now)).toBe('Used up')
  expect(inviteStatus({ ...invite, maxUses: 0 }, now)).toBe('Used up')
  expect(inviteStatus({ ...invite, isActive: false }, now)).toBe('Disabled')
  expect(inviteStatus({ ...invite, expiresAt: 'unreadable' }, now)).toBe(
    'Unknown'
  )
})
it('shows the two command scopes, then confirms the guild before requesting an invite', async () => {
  view()
  expect(screen.getByText('/link')).toBeVisible()
  expect(screen.getByText('/link-cluster')).toBeVisible()
  expect(screen.queryByText(/cluster-wide invite codes/i)).toBeNull()
  click('New invite for Iron Guard')
  expect(dialog().getByText(/30 days/)).toBeVisible()
  expect(props.onGenerateInvite).not.toHaveBeenCalled()
  fireEvent.click(dialog().getByRole('button', { name: 'Create invite' }))
  await screen.findAllByText('Iron Guard')
  expect(props.onGenerateInvite).toHaveBeenCalledWith('FIRST')
})
it('requires an explicit choice when disabling an invite and keeps the target on failure', async () => {
  props.onDeleteInvite.mockResolvedValueOnce(false)
  view()
  click('Disable invite EXAMPLE')
  fireEvent.click(dialog().getByRole('button', { name: 'Cancel' }))
  expect(props.onDeleteInvite).not.toHaveBeenCalled()
  click('Disable invite EXAMPLE')
  await act(async () => {
    fireEvent.click(dialog().getByRole('button', { name: 'Disable invite' }))
  })
  expect(props.onDeleteInvite).toHaveBeenCalledWith(4)
  expect(dialog().getByText('EXAMPLE')).toBeVisible()
})
it('keeps last known links when a refresh fails and prevents copying stale codes', () => {
  render(<DiscordBotSection {...props} discordLinksError="Interrupted" />)
  expect(screen.getByRole('alert')).toBeVisible()
  expect(screen.getAllByText('Iron Guard').length).toBeGreaterThan(0)
  for (const button of screen.getAllByRole('button', {
    name: 'Copy invite EXAMPLE'
  }))
    expect(button).toBeDisabled()
  click('Retry connections')
  expect(props.onRefresh).toHaveBeenCalled()
})
it('surfaces a rejected creation and never requests an unsupported cluster code', async () => {
  const request = vi
    .fn()
    .mockResolvedValue(Response.json({ success: false }, { status: 400 }))
  vi.stubGlobal('fetch', request)
  const fetchDiscordLinks = vi.fn()
  const { result } = renderHook(() => useDiscordInvites({ fetchDiscordLinks }))
  await act(async () => {
    await result.current.handleGenerateInvite('')
  })
  expect(request).not.toHaveBeenCalled()
  await act(async () => {
    await result.current.handleGenerateInvite('FIRST')
  })
  expect(JSON.parse(request.mock.calls[0]![1].body)).toEqual({
    scope: 'guild',
    guildCode: 'FIRST'
  })
  expect(result.current.inviteError).toBeTruthy()
  expect(result.current.generatingInviteFor).toBeNull()
  expect(fetchDiscordLinks).not.toHaveBeenCalled()
})
it('does not issue a second request during an active creation and handles a denied clipboard', async () => {
  const request = vi
    .fn()
    .mockResolvedValue(
      Response.json({ success: true, data: { invite_code: 'EXAMPLE' } })
    )
  vi.stubGlobal('fetch', request)
  const fetchDiscordLinks = vi.fn().mockResolvedValue(undefined)
  const { result } = renderHook(() => useDiscordInvites({ fetchDiscordLinks }))
  await act(async () => {
    await Promise.all([
      result.current.handleGenerateInvite('FIRST'),
      result.current.handleGenerateInvite('FIRST')
    ])
  })
  expect(request).toHaveBeenCalledTimes(1)
  expect(fetchDiscordLinks).toHaveBeenCalledTimes(1)
  expect(result.current.inviteSuccessMessage).toBeTruthy()
  vi.stubGlobal('navigator', {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }
  })
  await act(async () => {
    await result.current.handleCopyInvite('EXAMPLE')
  })
  expect(result.current.copiedInvite).toBeNull()
  expect(result.current.inviteError).toMatch(/copy/i)
})
