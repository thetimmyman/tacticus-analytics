import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ChangePasswordClient from '@/app/(dashboard)/profile/change-password/ChangePasswordClient'

const fx = vi.hoisted(() => ({
  update: vi.fn(),
  reset: vi.fn(),
  login: vi.fn(),
  list: vi.fn(),
  confirm: vi.fn(),
  router: { push: vi.fn(), refresh: vi.fn() }
}))
vi.mock('next/navigation', () => ({ useRouter: () => fx.router }))
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    auth: { updateUser: fx.update, resetPasswordForEmail: fx.reset }
  })
}))
vi.mock('@/app/lib/auth/mfa-client', () => ({
  listAuthenticatorFactors: fx.list,
  verifyAuthenticatorCode: fx.confirm
}))

const email = 'example@example.invalid'
const current = 'Synthetic current input'
const next = 'Synthetic-New-Example!72'
const field = (name: string) => screen.getByLabelText(name)
const button = (name: string) => screen.getByRole('button', { name })
const fill = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } })
const change = () => fireEvent.click(button('Change password'))
function complete() {
  fill('Current password', current)
  fill('New password', next)
  fill('Confirm new password', next)
}

describe('changing a password', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'hosted')
    vi.stubGlobal('fetch', fx.login)
    fx.update.mockResolvedValue({ error: null })
    fx.reset.mockResolvedValue({ error: null })
    fx.login.mockResolvedValue(new Response(JSON.stringify({ success: true })))
    fx.list.mockResolvedValue({
      ok: true,
      data: { verified: [{ id: 'example-factor' }] }
    })
    fx.confirm.mockResolvedValue({ ok: true })
    render(<ChangePasswordClient userEmail={email} />)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
  it('focuses the first invalid field before any request', async () => {
    change()
    await waitFor(() => expect(field('Current password')).toHaveFocus())
    fill('Current password', current)
    fill('New password', 'short')
    change()
    await waitFor(() => expect(field('New password')).toHaveFocus())
    expect(screen.getByRole('alert')).toHaveTextContent('12')
    fill('New password', next)
    fill('Confirm new password', 'something else')
    change()
    await waitFor(() => expect(field('Confirm new password')).toHaveFocus())
    expect(screen.getByRole('alert')).toHaveTextContent(/match/i)
    expect(fx.login).not.toHaveBeenCalled()
    expect(fx.update).not.toHaveBeenCalled()
  })
  it('shows completion and returns to account access on request', async () => {
    complete()
    change()
    expect(
      await screen.findByRole('heading', { name: 'Password changed' })
    ).toBeTruthy()
    expect(fx.login).toHaveBeenCalledTimes(1)
    expect(fx.update).toHaveBeenCalledWith({ password: next })
    expect(screen.queryByLabelText('Current password')).toBeNull()
    expect(fx.router.push).not.toHaveBeenCalled()
    fireEvent.click(button('Back to account access'))
    expect(fx.router.push).toHaveBeenCalledWith('/profile#access')
  })
  it('uses the existing authenticator step without sending another password request on a code retry', async () => {
    fx.login.mockResolvedValue(
      new Response(JSON.stringify({ success: true, mfaRequired: true }))
    )
    fx.confirm.mockResolvedValueOnce({
      ok: false,
      error: { code: 'mfa_verification_failed' }
    })
    complete()
    change()
    const code = await screen.findByLabelText('Authentication code')
    await waitFor(() => expect(code).toHaveFocus())
    expect(screen.queryByLabelText('Current password')).toBeNull()
    expect(fx.update).not.toHaveBeenCalled()
    fill('Authentication code', '12')
    fireEvent.click(button('Verify and change password'))
    expect(fx.confirm).not.toHaveBeenCalled()
    fill('Authentication code', '123 456')
    fireEvent.click(button('Verify and change password'))
    await waitFor(() => expect(code).toHaveValue(''))
    expect(fx.confirm).toHaveBeenCalledWith('example-factor', '123456')
    expect(fx.update).not.toHaveBeenCalled()
    fill('Authentication code', '345678')
    fireEvent.click(button('Verify and change password'))
    await screen.findByRole('heading', { name: 'Password changed' })
    expect(fx.login).toHaveBeenCalledTimes(1)
    expect(fx.update).toHaveBeenCalledTimes(1)
  })
  it('opens recovery explicitly and keeps the profile draft independent', async () => {
    fireEvent.click(button('Forgot your password?'))
    expect(fx.reset).not.toHaveBeenCalled()
    fireEvent.click(button('Email a reset link'))
    expect(await screen.findByText(/check your inbox/i)).toBeTruthy()
    expect(fx.reset).toHaveBeenCalledWith(email, {
      redirectTo: expect.stringContaining('type=recovery')
    })
    expect(fx.login).not.toHaveBeenCalled()
    expect(fx.update).not.toHaveBeenCalled()
    fireEvent.click(button('Cancel'))
    expect(fx.router.push).toHaveBeenCalledWith('/profile#access')
  })
})
