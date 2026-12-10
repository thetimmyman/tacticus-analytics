import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import MfaEnrollment from '@/app/components/auth/MfaEnrollment'
import { installMfaVerifyRouteFake } from '@/tests/helpers/mfa-verify-route-fake'
import { sdkFactorList, type FakeFactor } from '@/tests/helpers/mfa-factor-list'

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

const verifiedFactor: FakeFactor = {
  id: 'factor-1',
  factor_type: 'totp',
  status: 'verified',
  friendly_name: 'Authenticator app',
  created_at: '2030-01-02T00:00:00Z'
}

function withFactors(factors: FakeFactor[]) {
  auth.listFactors.mockResolvedValue(sdkFactorList(factors))
}

/**
 * A stateful stand-in for the auth server's factor store with its real rules: `enroll`
 * adds an unverified factor and refuses a name already in use (any status, any type),
 * `unenroll` deletes, and `listFactors` answers in the pinned SDK shape.
 */
function withFactorStore(initial: FakeFactor[]) {
  const store = [...initial]
  auth.listFactors.mockImplementation(async () => sdkFactorList([...store]))
  auth.unenroll.mockImplementation(async ({ factorId }) => {
    const index = store.findIndex((f) => f.id === factorId)
    if (index >= 0) store.splice(index, 1)
    return { data: { id: factorId }, error: null }
  })
  auth.enroll.mockImplementation(async ({ friendlyName }) => {
    if (store.some((f) => f.friendly_name === friendlyName)) {
      return {
        data: null,
        error: {
          status: 422,
          code: 'mfa_factor_name_conflict',
          message: `A factor with the friendly name "${friendlyName}" for this user already exists`
        }
      }
    }
    const id = `factor-new-${store.length}`
    store.push({
      id,
      factor_type: 'totp',
      status: 'unverified',
      friendly_name: friendlyName
    })
    return {
      data: {
        id,
        type: 'totp',
        totp: {
          qr_code: 'data:image/svg+xml;utf8,<svg></svg>',
          secret: 'JBSWY3DPEHPK3PXP'
        }
      },
      error: null
    }
  })
  return store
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
    withFactors([{ id: 'stale', factor_type: 'totp', status: 'unverified' }])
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

  describe('restarting an interrupted setup', () => {
    it('starts a fresh setup without removing anything', async () => {
      const store = withFactorStore([])
      render(<MfaEnrollment />)

      fireEvent.click(
        await screen.findByRole('button', { name: /set up two-factor/i })
      )

      expect(await screen.findByAltText(/qr code/i)).toBeInTheDocument()
      expect(auth.unenroll).not.toHaveBeenCalled()
      expect(store).toHaveLength(1)
      expect(store[0]).toMatchObject({ status: 'unverified' })
    })

    it('sees the unfinished factor the SDK keeps out of its totp list and replaces it', async () => {
      const store = withFactorStore([
        {
          id: 'stale',
          factor_type: 'totp',
          status: 'unverified',
          friendly_name: 'Authenticator app'
        },
        {
          id: 'phone-verified',
          factor_type: 'phone',
          status: 'verified',
          friendly_name: 'Phone'
        },
        {
          id: 'phone-unfinished',
          factor_type: 'phone',
          status: 'unverified',
          friendly_name: 'Other phone'
        }
      ])
      render(<MfaEnrollment />)

      expect(await screen.findByText(/did not finish/i)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /start again/i }))

      expect(await screen.findByAltText(/qr code/i)).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(auth.unenroll).toHaveBeenCalledTimes(1)
      expect(auth.unenroll).toHaveBeenCalledWith({ factorId: 'stale' })
      expect(store.map((f) => f.id)).toEqual([
        'phone-verified',
        'phone-unfinished',
        expect.stringMatching(/^factor-new-/)
      ])
    })

    it('does not count another factor type as two-factor being on', async () => {
      withFactorStore([
        { id: 'phone-verified', factor_type: 'phone', status: 'verified' }
      ])
      render(<MfaEnrollment />)

      expect(await screen.findByText('Off')).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: /set up two-factor/i })
      ).toBeInTheDocument()
    })

    it('reads the list again at start, so a setup interrupted after the card loaded is still cleared', async () => {
      const store = withFactorStore([])
      render(<MfaEnrollment />)
      const button = await screen.findByRole('button', {
        name: /set up two-factor/i
      })
      // Another tab starts a setup and is closed before it finishes.
      store.push({
        id: 'stale-elsewhere',
        factor_type: 'totp',
        status: 'unverified',
        friendly_name: 'Authenticator app'
      })

      fireEvent.click(button)

      expect(await screen.findByAltText(/qr code/i)).toBeInTheDocument()
      expect(auth.unenroll).toHaveBeenCalledWith({
        factorId: 'stale-elsewhere'
      })
    })

    it('never removes a verified authenticator, even one finished in another tab after the card loaded', async () => {
      const store = withFactorStore([])
      render(<MfaEnrollment />)
      const button = await screen.findByRole('button', {
        name: /set up two-factor/i
      })
      store.push({
        id: 'verified-elsewhere',
        factor_type: 'totp',
        status: 'verified',
        friendly_name: 'Authenticator app'
      })

      fireEvent.click(button)

      expect(await screen.findByText('On')).toBeInTheDocument()
      expect(auth.unenroll).not.toHaveBeenCalled()
      expect(auth.enroll).not.toHaveBeenCalled()
      expect(store.map((f) => f.id)).toEqual(['verified-elsewhere'])
    })

    it('explains a timed-out sign-in when the list is refused at start', async () => {
      withFactorStore([])
      render(<MfaEnrollment />)
      const button = await screen.findByRole('button', {
        name: /set up two-factor/i
      })
      auth.listFactors.mockResolvedValueOnce({
        data: null,
        error: {
          status: 401,
          code: 'session_not_found',
          message: 'Session not found'
        }
      })

      fireEvent.click(button)

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /sign-in has timed out/i
      )
      expect(auth.enroll).not.toHaveBeenCalled()
    })

    it('does not enroll when the list cannot be read at start', async () => {
      withFactorStore([])
      render(<MfaEnrollment />)
      const button = await screen.findByRole('button', {
        name: /set up two-factor/i
      })
      auth.listFactors.mockResolvedValueOnce({
        data: null,
        error: { status: 503, message: 'Service Unavailable' }
      })

      fireEvent.click(button)

      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(auth.enroll).not.toHaveBeenCalled()
      expect(auth.unenroll).not.toHaveBeenCalled()
    })
  })

  describe('honest status', () => {
    it('shows an unknown state, not "Off", when the factor list cannot be read', async () => {
      auth.listFactors.mockResolvedValue({
        data: null,
        error: { status: 503, message: 'Service Unavailable' }
      })
      render(<MfaEnrollment />)

      expect(await screen.findByTestId('mfa-status')).toHaveTextContent(
        'Unknown'
      )
      expect(screen.queryByText('Off')).toBeNull()
      expect(
        screen.queryByRole('button', { name: /set up two-factor/i })
      ).toBeNull()
      expect(screen.getByRole('alert')).toBeInTheDocument()

      withFactors([verifiedFactor])
      fireEvent.click(screen.getByRole('button', { name: /check again/i }))

      await waitFor(() =>
        expect(screen.getByTestId('mfa-status')).toHaveTextContent('On')
      )
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it.each([
      [
        'an error',
        () =>
          auth.listFactors.mockResolvedValue({
            data: null,
            error: { status: 503, message: 'Service Unavailable' }
          })
      ],
      [
        'a thrown failure',
        () =>
          auth.listFactors.mockRejectedValue(new TypeError('Failed to fetch'))
      ]
    ])(
      'drops a state it showed before when a later refresh gets %s',
      async (_label, failNextRead) => {
        withFactors([verifiedFactor])
        render(<MfaEnrollment />)
        fireEvent.click(
          await screen.findByRole('button', { name: /remove authenticator/i })
        )
        fireEvent.change(screen.getByLabelText('Authentication code'), {
          target: { value: '111111' }
        })
        failNextRead()
        fireEvent.click(
          screen.getByRole('button', { name: /turn off two-factor/i })
        )

        await waitFor(() =>
          expect(screen.getByTestId('mfa-status')).toHaveTextContent('Unknown')
        )
        expect(screen.queryByText('On')).toBeNull()
        expect(
          screen.queryByRole('button', { name: /remove authenticator/i })
        ).toBeNull()
        expect(
          screen.getByRole('button', { name: /check again/i })
        ).toBeInTheDocument()
      }
    )

    it('can be used again after a retry, whether the retry works or not', async () => {
      auth.listFactors.mockResolvedValue({
        data: null,
        error: { status: 503, message: 'Service Unavailable' }
      })
      render(<MfaEnrollment />)

      // A failed retry leaves "Check again" usable.
      fireEvent.click(
        await screen.findByRole('button', { name: /check again/i })
      )
      await waitFor(() => expect(auth.listFactors).toHaveBeenCalledTimes(2))
      expect(
        await screen.findByRole('button', { name: /check again/i })
      ).toBeEnabled()

      // A successful retry leaves the card ready for its next action.
      withFactors([])
      fireEvent.click(screen.getByRole('button', { name: /check again/i }))
      const setUp = await screen.findByRole('button', {
        name: /set up two-factor/i
      })
      expect(setUp).toBeEnabled()
      fireEvent.click(setUp)
      await waitFor(() => expect(auth.enroll).toHaveBeenCalledTimes(1))
    })

    it('shows an unknown state when reading the list throws', async () => {
      auth.listFactors.mockRejectedValue(new TypeError('Failed to fetch'))
      render(<MfaEnrollment />)

      expect(await screen.findByTestId('mfa-status')).toHaveTextContent(
        'Unknown'
      )
    })

    async function turnOn() {
      render(<MfaEnrollment />)
      fireEvent.click(
        await screen.findByRole('button', { name: /set up two-factor/i })
      )
      await screen.findByAltText(/qr code/i)
      fireEvent.change(screen.getByLabelText('Authentication code'), {
        target: { value: '654321' }
      })
      withFactors([{ ...verifiedFactor, id: 'factor-new' }])
      fireEvent.click(
        screen.getByRole('button', { name: /turn on two-factor/i })
      )
      await waitFor(() =>
        expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' })
      )
      return screen.findByText(/two-factor authentication is on/i)
    }

    it('does not claim other devices were signed out when the sign-out request fails', async () => {
      auth.signOut.mockResolvedValue({
        error: { status: 503, message: 'Service Unavailable' }
      })

      const notice = await turnOn()

      expect(notice).not.toHaveTextContent(/were signed out/i)
      expect(notice).toHaveTextContent(/couldn't sign out your other devices/i)
    })

    it('does not claim other devices were signed out when the sign-out request throws', async () => {
      auth.signOut.mockRejectedValue(new TypeError('Failed to fetch'))

      const notice = await turnOn()

      expect(notice).not.toHaveTextContent(/were signed out/i)
      expect(notice).toHaveTextContent(/couldn't sign out your other devices/i)
    })

    it('confirms the sign-out of other devices only when it succeeded', async () => {
      const notice = await turnOn()

      expect(notice).toHaveTextContent(/other devices were signed out/i)
    })
  })
})
