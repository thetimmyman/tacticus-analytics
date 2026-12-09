import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const oauth = { listGrants: vi.fn(), revokeGrant: vi.fn() }
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({ auth: { oauth } })
}))

const { ConnectedAppsPanel } =
  await import('@/app/(dashboard)/profile/ConnectedAppsPanel')

const GRANTS = [
  {
    client: {
      id: 'client-1',
      name: 'Example Assistant',
      uri: 'https://assistant.example.test',
      logo_uri: ''
    },
    scopes: ['openid', 'email'],
    granted_at: '2026-01-02T03:04:05Z'
  },
  {
    client: { id: 'client-2', name: 'Other Client', uri: '', logo_uri: '' },
    scopes: ['openid'],
    granted_at: '2026-01-01T00:00:00Z'
  }
]

beforeEach(() => {
  oauth.listGrants.mockReset()
  oauth.revokeGrant.mockReset()
})
afterEach(cleanup)

describe('ConnectedAppsPanel', () => {
  it('lists connected apps with their access', async () => {
    oauth.listGrants.mockResolvedValue({ data: GRANTS, error: null })
    render(<ConnectedAppsPanel />)
    expect(
      await screen.findByText('Example Assistant', { selector: 'p' })
    ).toBeInTheDocument()
    expect(
      screen.getByText('Other Client', { selector: 'p' })
    ).toBeInTheDocument()
    expect(screen.getByText('assistant.example.test')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Revoke/u })).toHaveLength(2)
  })

  it('shows an empty state', async () => {
    oauth.listGrants.mockResolvedValue({ data: [], error: null })
    render(<ConnectedAppsPanel />)
    expect(
      await screen.findByText('No apps are connected.')
    ).toBeInTheDocument()
  })

  it('shows an error state (not an empty list) and retries', async () => {
    oauth.listGrants
      .mockResolvedValueOnce({ data: null, error: { message: 'down' } })
      .mockResolvedValueOnce({ data: GRANTS, error: null })
    render(<ConnectedAppsPanel />)
    expect(
      await screen.findByText('Connected apps are unavailable')
    ).toBeInTheDocument()
    expect(screen.queryByText('No apps are connected.')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(
      await screen.findByText('Example Assistant', { selector: 'p' })
    ).toBeInTheDocument()
  })

  it('revokes a grant after confirmation', async () => {
    oauth.listGrants.mockResolvedValue({ data: GRANTS, error: null })
    oauth.revokeGrant.mockResolvedValue({ data: {}, error: null })
    render(<ConnectedAppsPanel />)
    await userEvent.click(
      await screen.findByRole('button', { name: /Revoke Example Assistant/u })
    )
    expect(oauth.revokeGrant).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Revoke access' })
    )
    expect(oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'client-1' })
    await waitFor(() =>
      expect(
        screen.queryByText('Example Assistant', { selector: 'p' })
      ).toBeNull()
    )
    expect(
      screen.getByText('Other Client', { selector: 'p' })
    ).toBeInTheDocument()
    expect(
      screen.getByText(/can no longer access your account/u)
    ).toBeInTheDocument()
  })

  it('cancelling the confirmation does not revoke', async () => {
    oauth.listGrants.mockResolvedValue({ data: GRANTS, error: null })
    render(<ConnectedAppsPanel />)
    await userEvent.click(
      await screen.findByRole('button', { name: /Revoke Other Client/u })
    )
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: /Cancel/u })
    )
    expect(oauth.revokeGrant).not.toHaveBeenCalled()
  })

  it('keeps the app listed and reports a failed revocation', async () => {
    oauth.listGrants.mockResolvedValue({ data: GRANTS, error: null })
    oauth.revokeGrant.mockResolvedValue({
      data: null,
      error: { message: 'nope' }
    })
    render(<ConnectedAppsPanel />)
    await userEvent.click(
      await screen.findByRole('button', { name: /Revoke Example Assistant/u })
    )
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Revoke access'
      })
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /could not be revoked/u
    )
    expect(
      screen.getByText('Example Assistant', { selector: 'p' })
    ).toBeInTheDocument()
  })
})
