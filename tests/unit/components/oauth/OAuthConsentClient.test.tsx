import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const oauth = {
  getAuthorizationDetails: vi.fn(),
  approveAuthorization: vi.fn(),
  denyAuthorization: vi.fn()
}
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({ auth: { oauth } })
}))

const { default: OAuthConsentClient, navigation } =
  await import('@/app/(auth)/oauth/consent/OAuthConsentClient')

const AUTH_ID = 'synthetic-authorization-1'
const DETAILS = {
  authorization_id: AUTH_ID,
  redirect_uri: 'https://assistant.example.test/callback',
  client: {
    id: 'client-1',
    name: 'Example Assistant',
    uri: 'https://assistant.example.test',
    logo_uri: ''
  },
  user: { id: 'user-1', email: 'player@example.test' },
  scope: 'openid email'
}

let assign: ReturnType<typeof vi.fn<(url: string) => void>>

beforeEach(() => {
  for (const fn of Object.values(oauth)) fn.mockReset()
  assign = vi.fn<(url: string) => void>()
  vi.spyOn(navigation, 'assign').mockImplementation(assign)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('OAuthConsentClient', () => {
  it('shows the client, account, redirect host and access warning', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETAILS,
      error: null
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    expect(screen.getByRole('status')).toHaveTextContent(/Loading/u)
    expect(
      await screen.findByRole('heading', {
        name: /Example Assistant wants to access your Tacticus Analytics account/u
      })
    ).toBeInTheDocument()
    expect(screen.getByText('player@example.test')).toBeInTheDocument()
    expect(screen.getByText('assistant.example.test')).toBeInTheDocument()
    expect(
      screen.getByText(/Read guild war results for your guild/u)
    ).toBeInTheDocument()
    expect(screen.getByText('See your email address')).toBeInTheDocument()
    expect(screen.getByText(/Only approve apps you trust/u)).toBeInTheDocument()
    expect(oauth.getAuthorizationDetails).toHaveBeenCalledWith(AUTH_ID)
    expect(oauth.approveAuthorization).not.toHaveBeenCalled()
  })

  it('approves only on an explicit click and follows the returned redirect', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETAILS,
      error: null
    })
    oauth.approveAuthorization.mockResolvedValue({
      data: {
        redirect_url: 'https://assistant.example.test/callback?code=abc&state=s'
      },
      error: null
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Allow' }))
    expect(oauth.approveAuthorization).toHaveBeenCalledWith(AUTH_ID, {
      skipBrowserRedirect: true
    })
    expect(oauth.denyAuthorization).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'https://assistant.example.test/callback?code=abc&state=s'
      )
    )
  })

  it('denies and returns the user to the client', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETAILS,
      error: null
    })
    oauth.denyAuthorization.mockResolvedValue({
      data: {
        redirect_url:
          'https://assistant.example.test/callback?error=access_denied'
      },
      error: null
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Deny' }))
    expect(oauth.denyAuthorization).toHaveBeenCalledWith(AUTH_ID, {
      skipBrowserRedirect: true
    })
    expect(oauth.approveAuthorization).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'https://assistant.example.test/callback?error=access_denied'
      )
    )
  })

  it('shows an error when the request cannot be loaded', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: null,
      error: { message: 'not found' }
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /cannot be used/u
    )
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull()
  })

  it('shows an error when loading throws', async () => {
    oauth.getAuthorizationDetails.mockRejectedValue(new Error('network'))
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('shows an error and does not navigate when approval fails', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETAILS,
      error: null
    })
    oauth.approveAuthorization.mockResolvedValue({
      data: null,
      error: { message: 'expired' }
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Allow' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /could not be saved/u
    )
    expect(assign).not.toHaveBeenCalled()
  })

  it('refuses a script-scheme redirect', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETAILS,
      error: null
    })
    oauth.approveAuthorization.mockResolvedValue({
      data: { redirect_url: 'javascript:alert(1)' },
      error: null
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Allow' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(assign).not.toHaveBeenCalled()
  })

  it('continues straight to the client when consent was already given', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: {
        redirect_url: 'https://assistant.example.test/callback?code=xyz'
      },
      error: null
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'https://assistant.example.test/callback?code=xyz'
      )
    )
    expect(screen.getByRole('status')).toHaveTextContent(/Already authorized/u)
  })
})
