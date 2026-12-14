import { act, render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import ClientPage from '@/app/(auth)/auth/error/ClientPage'

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  router: { replace: vi.fn() },
  log: vi.fn(),
  query: new URLSearchParams()
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => mocks.query,
  useRouter: () => mocks.router
}))
vi.mock('@/app/lib/logging/client', () => ({
  createComponentLogger: () => ({
    error: mocks.log,
    info: mocks.log,
    warn: mocks.log
  })
}))
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({ auth: { getSession: mocks.getSession } })
}))
vi.mock('@/app/lib/auth/config', () => ({
  authConfig: { redirects: { afterLogin: '/home' } }
}))
describe('Sign-in recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.query = new URLSearchParams('error=access_denied')
  })
  it('keeps checking and signed-out states distinct while offering navigation', async () => {
    let finish!: (value: unknown) => void
    mocks.getSession.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    render(<ClientPage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Checking sign-in'
    )
    expect(
      screen.getByRole('link', { name: 'Log in' }).getAttribute('href')
    ).toBe('/auth/login')
    await act(async () => finish({ data: { session: null } }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Sign-in cancelled'
    )
    expect(mocks.router.replace).not.toHaveBeenCalled()
  })
  it('takes someone already signed in back to their workspace without adding the failure to history', async () => {
    mocks.getSession.mockResolvedValueOnce({ data: { session: {} } })
    render(<ClientPage />)
    await waitFor(() =>
      expect(mocks.router.replace).toHaveBeenCalledWith('/home')
    )
    expect(screen.queryByText('Sign-in cancelled')).toBeNull()
  })
  it('does not redirect once the visitor has left', async () => {
    let finish!: (value: unknown) => void
    mocks.getSession.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const { unmount } = render(<ClientPage />)
    unmount()
    await act(async () => finish({ data: { session: {} } }))
    expect(mocks.router.replace).not.toHaveBeenCalled()
  })
  it('shows a usable fallback when the session check fails', async () => {
    mocks.query = new URLSearchParams(
      'error=session_exchange&description=example-note'
    )
    mocks.getSession.mockRejectedValueOnce(new Error('Example'))
    render(<ClientPage />)
    expect(await screen.findByText('Sign-in interrupted')).toBeTruthy()
    expect(screen.queryByText(/example-note/)).toBeNull()
    expect(JSON.stringify(mocks.log.mock.calls)).not.toContain('example-note')
  })
})
