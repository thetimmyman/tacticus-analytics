import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import MfaChallenge from './MfaChallenge'
import MfaEnrollment from './MfaEnrollment'

/**
 * Visual qualification fixtures for optional two-factor sign-in. The Storybook
 * data fixture answers with invented factors and outcomes chosen by the story
 * name; no auth server is involved, so these qualify presentation only.
 */
const meta: Meta = {
  title: 'Auth/Two-factor',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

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
  render: () => <MfaChallenge redirectTo="/home" />,
  play: async ({ canvasElement }) => {
    await submitCode(canvasElement, /verify and sign in/i)
    await expect(
      await within(canvasElement).findByRole('alert')
    ).toHaveTextContent(/didn't match/i)
  }
}

export const ChallengeExpiredCode: Story = {
  render: () => <MfaChallenge redirectTo="/home" />,
  play: async ({ canvasElement }) => {
    await submitCode(canvasElement, /verify and sign in/i)
    await expect(
      await within(canvasElement).findByRole('alert')
    ).toHaveTextContent(/expired/i)
  }
}

export const ChallengeLocked: Story = {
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
    await within(canvasElement).findByRole('alert')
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
