import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import MfaEnrollment from '@/app/components/auth/MfaEnrollment'
import { installMfaVerifyRouteFake } from '@/tests/helpers/mfa-verify-route-fake'

const auth = vi.hoisted(() => ({
  listFactors: vi.fn(),
  enroll: vi.fn(),
  unenroll: vi.fn(),
  challenge: vi.fn(),
  verify: vi.fn(),
  signOut: vi.fn()
}))

vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    auth: {
      signOut: auth.signOut,
      mfa: {
        listFactors: auth.listFactors,
        enroll: auth.enroll,
        unenroll: auth.unenroll,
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

const verifiedFactor = {
  id: 'factor-1',
  status: 'verified',
  friendly_name: 'Authenticator app',
  created_at: '2030-01-02T00:00:00Z'
}

function withFactors(totp: unknown[]) {
  auth.listFactors.mockResolvedValue({ data: { totp }, error: null })
}

describe('MfaEnrollment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    withFactors([])
    auth.enroll.mockResolvedValue({
      data: {
        id: 'factor-new',
        totp: {
          qr_code: 'data:image/svg+xml;utf8,<svg></svg>',
          secret: 'JBSWY3DPEHPK3PXP'
        }
      },
      error: null
    })
    auth.unenroll.mockResolvedValue({ data: {}, error: null })
    auth.challenge.mockResolvedValue({
      data: { id: 'challenge-1' },
      error: null
    })
    auth.verify.mockResolvedValue({ data: {}, error: null })
    auth.signOut.mockResolvedValue({ error: null })
    installMfaVerifyRouteFake(auth)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports the off state with an action to set up', async () => {
    render(<MfaEnrollment />)

    expect(
      await screen.findByRole('button', { name: /set up two-factor/i })
    ).toBeInTheDocument()
    expect(screen.getByText('Off')).toBeInTheDocument()
    expect(screen.getByText(/it is optional/i)).toBeInTheDocument()
  })

  it('shows the QR code and the setup key, then activates with a code and signs out other devices', async () => {
    render(<MfaEnrollment />)
    fireEvent.click(
      await screen.findByRole('button', { name: /set up two-factor/i })
    )

    expect(await screen.findByAltText(/qr code/i)).toBeInTheDocument()
    expect(screen.getByTestId('mfa-secret')).toHaveTextContent(
      'JBSWY3DPEHPK3PXP'
    )

    const input = screen.getByLabelText('Authentication code')
    expect(input).toHaveAttribute('autocomplete', 'one-time-code')
    fireEvent.change(input, { target: { value: '654321' } })
    withFactors([{ ...verifiedFactor, id: 'factor-new' }])
    fireEvent.click(screen.getByRole('button', { name: /turn on two-factor/i }))

    await waitFor(() =>
      expect(auth.verify).toHaveBeenCalledWith({
        factorId: 'factor-new',
        challengeId: 'challenge-1',
        code: '654321'
      })
    )
    await waitFor(() =>
      expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' })
    )
    expect(await screen.findByText('On')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      /other devices were signed out/i
    )
  })

  it('does not report success or sign out other devices when the code is wrong', async () => {
    auth.verify.mockResolvedValue({
      data: null,
      error: { code: 'mfa_verification_failed', message: 'Invalid TOTP code' }
    })
    render(<MfaEnrollment />)
    fireEvent.click(
      await screen.findByRole('button', { name: /set up two-factor/i })
    )
    await screen.findByAltText(/qr code/i)

    fireEvent.change(screen.getByLabelText('Authentication code'), {
      target: { value: '000000' }
    })
    fireEvent.click(screen.getByRole('button', { name: /turn on two-factor/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/didn't match/i)
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(screen.queryByText('On')).not.toBeInTheDocument()
  })

  it('removes the unfinished factor when setup is cancelled', async () => {
    render(<MfaEnrollment />)
    fireEvent.click(
      await screen.findByRole('button', { name: /set up two-factor/i })
    )
    await screen.findByAltText(/qr code/i)

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    await waitFor(() =>
      expect(auth.unenroll).toHaveBeenCalledWith({ factorId: 'factor-new' })
    )
  })

  it('clears an abandoned setup before starting a new one', async () => {
    withFactors([{ id: 'stale', status: 'unverified' }])
    render(<MfaEnrollment />)

    fireEvent.click(await screen.findByRole('button', { name: /start again/i }))

    await waitFor(() => expect(auth.enroll).toHaveBeenCalled())
    expect(auth.unenroll).toHaveBeenCalledWith({ factorId: 'stale' })
    expect(auth.unenroll.mock.invocationCallOrder[0]).toBeLessThan(
      auth.enroll.mock.invocationCallOrder[0]
    )
  })

  it('lists the enrolled authenticator', async () => {
    withFactors([verifiedFactor])
    render(<MfaEnrollment />)

    expect(await screen.findByText('On')).toBeInTheDocument()
    expect(screen.getByText(/authenticator app is set up/i)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /remove authenticator/i })
    ).toBeInTheDocument()
  })

  it('requires a fresh verified code before it asks the auth server to remove the factor', async () => {
    withFactors([verifiedFactor])
    render(<MfaEnrollment />)
    fireEvent.click(
      await screen.findByRole('button', { name: /remove authenticator/i })
    )

    fireEvent.change(screen.getByLabelText('Authentication code'), {
      target: { value: '111111' }
    })
    withFactors([])
    fireEvent.click(
      screen.getByRole('button', { name: /turn off two-factor/i })
    )

    await waitFor(() =>
      expect(auth.unenroll).toHaveBeenCalledWith({ factorId: 'factor-1' })
    )
    expect(auth.verify.mock.invocationCallOrder[0]).toBeLessThan(
      auth.unenroll.mock.invocationCallOrder[0]
    )
    expect(await screen.findByText('Off')).toBeInTheDocument()
  })

  it('keeps the factor when the removal code is wrong', async () => {
    withFactors([verifiedFactor])
    auth.verify.mockResolvedValue({
      data: null,
      error: { code: 'mfa_verification_failed', message: 'Invalid TOTP code' }
    })
    render(<MfaEnrollment />)
    fireEvent.click(
      await screen.findByRole('button', { name: /remove authenticator/i })
    )

    fireEvent.change(screen.getByLabelText('Authentication code'), {
      target: { value: '222222' }
    })
    fireEvent.click(
      screen.getByRole('button', { name: /turn off two-factor/i })
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(/didn't match/i)
    expect(auth.unenroll).not.toHaveBeenCalled()
  })

  it('surfaces the auth server refusing a removal from an unchallenged session', async () => {
    withFactors([verifiedFactor])
    auth.unenroll.mockResolvedValue({
      data: null,
      error: { code: 'insufficient_aal', message: 'AAL2 required', status: 401 }
    })
    render(<MfaEnrollment />)
    fireEvent.click(
      await screen.findByRole('button', { name: /remove authenticator/i })
    )
    fireEvent.change(screen.getByLabelText('Authentication code'), {
      target: { value: '333333' }
    })

    fireEvent.click(
      screen.getByRole('button', { name: /turn off two-factor/i })
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(/sign in again/i)
    expect(screen.getByText('On')).toBeInTheDocument()
  })
})
