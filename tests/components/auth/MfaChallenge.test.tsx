import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import MfaChallenge from '@/app/components/auth/MfaChallenge'
import { installMfaVerifyRouteFake } from '@/tests/helpers/mfa-verify-route-fake'
import { sdkFactorList } from '@/tests/helpers/mfa-factor-list'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  getAuthenticatorAssuranceLevel: vi.fn(),
  listFactors: vi.fn(),
  challenge: vi.fn(),
  verify: vi.fn()
}))

vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    auth: {
      getSession: auth.getSession,
      mfa: {
        getAuthenticatorAssuranceLevel: auth.getAuthenticatorAssuranceLevel,
        listFactors: auth.listFactors,
        challenge: auth.challenge,
        verify: auth.verify
      }
    }
  })
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href
  }: {
    children: React.ReactNode
    href: string
  }) => <a href={href}>{children}</a>
}))

vi.mock('@/app/lib/auth/config', () => ({
  authConfig: { redirects: { afterLogin: '/home' } }
}))

const assign = vi.fn()
const replace = vi.fn()

function signedInWithAuthenticator() {
  auth.getSession.mockResolvedValue({
    data: { session: { access_token: 't' } }
  })
  auth.getAuthenticatorAssuranceLevel.mockResolvedValue({
    data: { currentLevel: 'aal1', nextLevel: 'aal2' }
  })
  auth.listFactors.mockResolvedValue(
    sdkFactorList([{ id: 'factor-1', factor_type: 'totp', status: 'verified' }])
  )
  auth.challenge.mockResolvedValue({ data: { id: 'challenge-1' }, error: null })
  auth.verify.mockResolvedValue({ data: {}, error: null })
}

async function ready() {
  const input = await screen.findByLabelText('Authentication code')
  return input as HTMLInputElement
}

describe('MfaChallenge', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    signedInWithAuthenticator()
    vi.stubGlobal('location', { assign, replace, href: '' })
    installMfaVerifyRouteFake(auth)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows a labelled one-time-code field that the browser can autofill', async () => {
    render(<MfaChallenge redirectTo="/wars" />)

    const input = await ready()

    expect(input).toHaveAttribute('autocomplete', 'one-time-code')
    expect(input).toHaveAttribute('inputmode', 'numeric')
    expect(input).toBeRequired()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Two-factor verification'
    )
  })

  it('verifies the code against the enrolled factor and continues to the page it came from', async () => {
    render(<MfaChallenge redirectTo="/wars?season=2" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '123 456' } })
    expect(input.value).toBe('123456')
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/wars?season=2'))
    expect(auth.challenge).toHaveBeenCalledWith({ factorId: 'factor-1' })
    expect(auth.verify).toHaveBeenCalledWith({
      factorId: 'factor-1',
      challengeId: 'challenge-1',
      code: '123456'
    })
  })

  it('refuses an off-site return address', async () => {
    render(<MfaChallenge redirectTo="https://evil.example/x" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/home'))
  })

  it('announces a wrong code, clears the field and keeps the user on the page', async () => {
    auth.verify.mockResolvedValue({
      data: null,
      error: { code: 'mfa_verification_failed', message: 'Invalid TOTP code' }
    })
    render(<MfaChallenge redirectTo="/wars" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/didn't match/i)
    expect(assign).not.toHaveBeenCalled()
    expect(input.value).toBe('')
  })

  it('explains an expired code', async () => {
    auth.challenge.mockResolvedValue({
      data: null,
      error: { code: 'mfa_challenge_expired', message: 'expired' }
    })
    render(<MfaChallenge redirectTo="/wars" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/expired/i)
  })

  it('pauses the form with a visible countdown after the auth server rate-limits attempts', async () => {
    auth.verify.mockResolvedValue({
      data: null,
      error: {
        status: 429,
        code: 'over_request_rate_limit',
        message: 'rate limit'
      }
    })
    render(<MfaChallenge redirectTo="/wars" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /too many attempts/i
    )
    expect(
      screen.getByRole('button', { name: /try again in \d+s/i })
    ).toBeDisabled()
    expect(screen.getByText(/verification is paused/i)).toBeInTheDocument()
  })

  it('pauses for the route Retry-After when the account budget is spent', async () => {
    auth.verify.mockResolvedValue({
      data: null,
      error: {
        status: 429,
        code: 'over_request_rate_limit',
        message: 'Too many attempts',
        retryAfterSeconds: 240
      }
    })
    render(<MfaChallenge redirectTo="/wars" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    expect(
      await screen.findByRole('button', { name: /try again in 240s/i })
    ).toBeDisabled()
  })

  it('does not call the auth server for an incomplete code', async () => {
    render(<MfaChallenge redirectTo="/wars" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '123' } })
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/6-digit/i)
    expect(auth.challenge).not.toHaveBeenCalled()
  })

  it('sends a visitor with no session to sign in', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } })
    render(<MfaChallenge redirectTo="/wars" />)

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/auth/login?redirectTo=%2Fwars')
    )
  })

  it('moves on when the session already passed the challenge', async () => {
    auth.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal2', nextLevel: 'aal2' }
    })
    render(<MfaChallenge redirectTo="/wars" />)

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/wars'))
  })

  it('continues to the destination once the authenticator was removed, keeping other factors out of it', async () => {
    auth.listFactors.mockResolvedValue(
      sdkFactorList([
        { id: 'factor-unfinished', factor_type: 'totp', status: 'unverified' },
        { id: 'factor-phone', factor_type: 'phone', status: 'verified' }
      ])
    )
    render(<MfaChallenge redirectTo="/wars" />)

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/wars'))
    expect(screen.queryByLabelText('Authentication code')).toBeNull()
    expect(auth.challenge).not.toHaveBeenCalled()
  })

  it('still challenges an account whose authenticator remains verified', async () => {
    auth.listFactors.mockResolvedValue(
      sdkFactorList([
        { id: 'factor-unfinished', factor_type: 'totp', status: 'unverified' },
        { id: 'factor-1', factor_type: 'totp', status: 'verified' }
      ])
    )
    render(<MfaChallenge redirectTo="/wars" />)

    await ready()
    expect(assign).not.toHaveBeenCalled()
  })

  it('reports a temporary verify-route outage as retryable, not a wrong code or lost session', async () => {
    auth.verify.mockResolvedValue({
      data: null,
      error: {
        status: 503,
        code: 'auth_unavailable',
        message: 'Authentication service temporarily unavailable',
        retryAfterSeconds: 5
      }
    })
    render(<MfaChallenge redirectTo="/wars" />)
    const input = await ready()

    fireEvent.change(input, { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: /verify and sign in/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/please try again/i)
    expect(alert).not.toHaveTextContent(/didn't match|sign in again/i)
    expect(
      screen.getByRole('button', { name: /verify and sign in/i })
    ).toBeEnabled()
    expect(assign).not.toHaveBeenCalled()
  })

  it('signs out from the challenge screen', async () => {
    render(<MfaChallenge redirectTo="/wars" />)
    await ready()

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/auth/login'))
    expect(fetch).toHaveBeenCalledWith(
      '/api/auth/signout',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('links to recovery guidance for a lost authenticator', async () => {
    render(<MfaChallenge redirectTo="/wars" />)
    await ready()

    expect(
      screen.getByRole('link', { name: /how to recover your account/i })
    ).toHaveAttribute('href', '/faq#two-factor')
  })
})
