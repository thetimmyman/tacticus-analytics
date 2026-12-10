import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import MfaChallenge from './MfaChallenge'
import MfaEnrollment from './MfaEnrollment'
import { MFA_VERIFY_ENDPOINT } from '@/app/lib/auth/mfa-client'

/**
 * Visual qualification fixtures for optional two-factor sign-in. The Storybook
 * data fixture answers with invented factors chosen by the story name, and code
 * checks reach a stand-in for the app's verify route; no auth server is involved,
 * so these qualify presentation only.
 */
const meta: Meta = {
  title: 'Auth/Two-factor',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

type VerifyOutcome = 'accepted' | 'wrong-code' | 'expired-code' | 'locked'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const VERIFY_FAILURES: Record<
  Exclude<VerifyOutcome, 'accepted'>,
  { status: number; error: Record<string, unknown> }
> = {
  'wrong-code': {
    status: 400,
    error: { code: 'mfa_verification_failed', message: 'Invalid TOTP code' }
  },
  'expired-code': {
    status: 422,
    error: { code: 'mfa_challenge_expired', message: 'Challenge expired' }
  },
  locked: {
    status: 429,
    error: {
      code: 'over_request_rate_limit',
      message: 'Too many attempts',
      retryAfterSeconds: 60
    }
  }
}

/**
 * Stands in for `POST /api/auth/mfa/verify` for one story. Requests are checked as the
 * route checks them (UUID factor id, six digits), and one the route would reject fails
 * the story. Other requests pass through untouched; the original fetch is restored after.
 */
function stubVerifyRoute(outcome: VerifyOutcome) {
  return () => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : String(input)
      if (url !== MFA_VERIFY_ENDPOINT) return original(input, init)
      const json = (status: number, body: unknown) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' }
        })
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        factorId?: unknown
        code?: unknown
      }
      if (
        typeof body.factorId !== 'string' ||
        !UUID_RE.test(body.factorId) ||
        typeof body.code !== 'string' ||
        !/^\d{6}$/.test(body.code)
      ) {
        // The real route answers 400 here; fail loudly instead, so a fixture with a
        // malformed factor id cannot pass as a wrong-code story.
        throw new Error('Story sent a request the verify route would reject')
      }
      if (outcome === 'accepted') return json(200, { ok: true })
      const failure = VERIFY_FAILURES[outcome]
      return json(failure.status, {
        ok: false,
        error: { ...failure.error, status: failure.status }
      })
    }
    return () => {
      window.fetch = original
    }
  }
}

async function submitCode(canvasElement: HTMLElement, label: RegExp) {
  const canvas = within(canvasElement)
  const field = await canvas.findByLabelText('Authentication code')
  await userEvent.type(field, '123456')
  await userEvent.click(await canvas.findByRole('button', { name: label }))
}

export const Challenge: Story = {
  render: () => <MfaChallenge redirectTo="/home" />
}

export const ChallengeWrongCode: Story = {
  beforeEach: stubVerifyRoute('wrong-code'),
  render: () => <MfaChallenge redirectTo="/home" />,
  play: async ({ canvasElement }) => {
    await submitCode(canvasElement, /verify and sign in/i)
    await expect(
      await within(canvasElement).findByRole('alert')
    ).toHaveTextContent(/didn't match/i)
  }
}

export const ChallengeExpiredCode: Story = {
  beforeEach: stubVerifyRoute('expired-code'),
  render: () => <MfaChallenge redirectTo="/home" />,
  play: async ({ canvasElement }) => {
    await submitCode(canvasElement, /verify and sign in/i)
    await expect(
      await within(canvasElement).findByRole('alert')
    ).toHaveTextContent(/expired/i)
  }
}

export const ChallengeLocked: Story = {
  beforeEach: stubVerifyRoute('locked'),
  render: () => <MfaChallenge redirectTo="/home" />,
  play: async ({ canvasElement }) => {
    await submitCode(canvasElement, /verify and sign in/i)
    await expect(
      await within(canvasElement).findByRole('alert')
    ).toHaveTextContent(/too many attempts/i)
  }
}

export const EnrollmentOff: Story = {
  render: () => (
    <div className="mx-auto max-w-3xl p-4">
      <MfaEnrollment />
    </div>
  )
}

export const EnrollmentScan: Story = {
  render: () => (
    <div className="mx-auto max-w-3xl p-4">
      <MfaEnrollment />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', {
        name: /set up two-factor/i
      })
    )
    await within(canvasElement).findByTestId('mfa-secret')
  }
}

export const EnrollmentScanWrongCode: Story = {
  beforeEach: stubVerifyRoute('wrong-code'),
  render: () => (
    <div className="mx-auto max-w-3xl p-4">
      <MfaEnrollment />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', {
        name: /set up two-factor/i
      })
    )
    await within(canvasElement).findByTestId('mfa-secret')
    await submitCode(canvasElement, /turn on two-factor/i)
    await expect(
      await within(canvasElement).findByRole('alert')
    ).toHaveTextContent(/didn't match/i)
  }
}

export const EnrolledOn: Story = {
  name: 'Enrolled (on)',
  render: () => (
    <div className="mx-auto max-w-3xl p-4">
      <MfaEnrollment />
    </div>
  )
}
