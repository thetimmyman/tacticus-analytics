import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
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
      /could not confirm/u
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
  it('separates reports from requested account information and explains the account boundary', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: { ...DETAILS, scope: 'profile openid profile custom-report' },
      error: null
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await screen.findByRole('button', { name: 'Allow' })
    expect(
      screen.getByRole('list', { name: 'Connector reports' })
    ).toHaveTextContent('Read guild war results')
    const account = screen.getByRole('list', { name: 'Account information' })
    expect(account).toHaveTextContent('custom-report')
    expect(account).not.toHaveTextContent('guild war')
    expect(screen.getAllByText('See your basic profile')).toHaveLength(1)
    expect(screen.getByText(/act with your account/u)).toBeInTheDocument()
    expect(screen.getByText(/administrator/iu)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deny' })).not.toHaveFocus()
    expect(screen.getByRole('button', { name: 'Allow' })).not.toHaveFocus()
  })

  it('does not infer missing account information or display a blank app name', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: {
        ...DETAILS,
        scope: '',
        client: { ...DETAILS.client, name: '   ' }
      },
      error: null
    })
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await screen.findByRole('heading', { name: /An unnamed app/u })
    expect(
      screen.queryByRole('list', { name: 'Account information' })
    ).toBeNull()
    expect(
      screen.getByRole('list', { name: 'Connector reports' })
    ).toBeInTheDocument()
  })

  it('shows the pending choice and offers a way to verify an unconfirmed response', async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({
      data: DETAILS,
      error: null
    })
    let finish: () => void = () => {}
    oauth.approveAuthorization.mockReturnValue(
      new Promise((_, reject) => {
        finish = () => reject(new Error('simulated interruption'))
      })
    )
    render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Allow' }))
    expect(screen.getByRole('button', { name: 'Allowing…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Deny' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(/Allow/u)
    finish()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/could not confirm/u)
    expect(alert).not.toHaveTextContent('Nothing was authorized')
    expect(
      screen.getByRole('link', { name: 'Review connected apps' })
    ).toHaveAttribute('href', '/profile#connected-apps')
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull()
    expect(assign).not.toHaveBeenCalled()
    expect(oauth.denyAuthorization).not.toHaveBeenCalled()
  })

  it('clears the previous app while a different connection loads', async () => {
    oauth.getAuthorizationDetails
      .mockResolvedValueOnce({ data: DETAILS, error: null })
      .mockReturnValueOnce(new Promise(() => {}))
    const view = render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await screen.findByRole('button', { name: 'Allow' })
    view.rerender(
      <OAuthConsentClient authorizationId="synthetic-authorization-2" />
    )
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull()
    expect(screen.queryByText('player@example.test')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(/Loading/u)
    expect(oauth.approveAuthorization).not.toHaveBeenCalled()
  })
  it('stays on the new review if an earlier decision finishes later', async () => {
    oauth.getAuthorizationDetails
      .mockResolvedValueOnce({ data: DETAILS, error: null })
      .mockResolvedValueOnce({
        data: {
          ...DETAILS,
          authorization_id: 'example-next',
          client: { ...DETAILS.client, name: 'Different app' }
        },
        error: null
      })
    let finish: () => void = () => {}
    oauth.denyAuthorization.mockReturnValue(
      new Promise((resolve) => {
        finish = () =>
          resolve({
            data: { redirect_url: 'https://assistant.example.test/finished' },
            error: null
          })
      })
    )
    const view = render(<OAuthConsentClient authorizationId={AUTH_ID} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Deny' }))
    view.rerender(<OAuthConsentClient authorizationId="example-next" />)
    await screen.findByRole('heading', { name: /Different app/ })
    await act(async () => {
      finish()
    })
    expect(assign).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Deny' })).toBeEnabled()
    expect(oauth.denyAuthorization).toHaveBeenCalledTimes(1)
  })
})
