import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { UserManager } from '@/app/(dashboard)/admin/feature-releases/UserManager'

const sample = {
  user_id: 'example-01',
  display_name: 'Amber Signal',
  email: 'signal@example.com',
  guild_code: 'SAMPLE',
  role: 'officer',
  granted_at: '2026-01-01T12:00:00Z',
  notes: 'Test group',
  expires_at: null
}
const expired = {
  ...sample,
  user_id: 'example-02',
  display_name: 'Old Signal',
  email: 'archive@example.com',
  expires_at: '2026-01-02T12:00:00Z'
}
type Mode =
  | 'current'
  | 'changed'
  | 'interrupted'
  | 'denied'
  | 'notSaved'
  | 'recover'
  | 'empty'
  | 'readback'
function open(view: 'alpha' | 'beta' | 'admin', mode: Mode = 'current') {
  let reads = 0
  let removed = false
  const route =
    '/api/admin/' + (view === 'admin' ? 'app-admins' : view + '-testers')
  const write = vi.fn((body: unknown) => {
    if (mode === 'interrupted')
      return Promise.reject(new Error('Internal diagnostic'))
    if (mode === 'denied')
      return Response.json({ error: 'Internal diagnostic' }, { status: 409 })
    if (mode !== 'notSaved') removed = true
    return Response.json({ success: !!body })
  })
  const fetcher = vi.fn((path: string, init?: RequestInit) => {
    if (path === route + '/remove') return write(JSON.parse(String(init?.body)))
    if (path !== route)
      return Response.json({ guilds: [], users: [], total: 0 })
    reads++
    if ((mode === 'recover' && reads === 1) || (mode === 'readback' && removed))
      return Response.json({}, { status: 503 })
    const active =
      mode === 'changed' && reads > 1
        ? { ...sample, email: 'changed@example.com' }
        : sample
    const rows = removed ? [] : [active]
    if (view === 'admin')
      return Response.json({
        admins: [
          ...rows.map((row) => ({
            ...row,
            is_app_admin: true,
            is_self: false
          })),
          { ...expired, is_app_admin: true, is_self: true }
        ]
      })
    return Response.json({
      testers:
        mode === 'empty'
          ? []
          : [
              ...rows,
              expired,
              {
                ...sample,
                user_id: 'example-03',
                email: 'Unknown',
                display_name: 'Unresolved user'
              }
            ]
    })
  })
  vi.stubGlobal('fetch', fetcher)
  render(<UserManager />)
  fireEvent.click(
    screen.getByRole('button', {
      name:
        view === 'admin'
          ? 'App Admins'
          : view === 'alpha'
            ? 'Alpha Testers'
            : 'Beta Testers'
    })
  )
  return { fetcher, write, route }
}
afterEach(() => vi.unstubAllGlobals())
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const openRemoval = async () =>
  fireEvent.click(
    await screen.findByRole('button', { name: /Remove .*Amber Signal/ })
  )
const confirm = () =>
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: /^Remove / })
  )
describe('Access lists', () => {
  it('loads only the chosen list and keeps own administration read only', async () => {
    const { fetcher } = open('admin')
    expect(await screen.findByText('You')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Remove .*Old Signal/ })
    ).toBeNull()
    expect(button(/Remove .*Amber Signal/)).toBeEnabled()
    expect(fetcher.mock.calls.map((call) => call[0])).toEqual([
      '/api/admin/app-admins'
    ])
  })
  it('distinguishes expired grants and unresolved addresses, filters locally and resets', async () => {
    const { fetcher } = open('beta')
    expect(await screen.findByText('Old Signal')).toBeInTheDocument()
    expect(screen.getByText('Email unavailable')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Remove .*Unresolved user/ })
    ).toBeNull()
    fireEvent.change(screen.getByLabelText('Grant status'), {
      target: { value: 'expired' }
    })
    expect(screen.queryByText('Amber Signal')).toBeNull()
    expect(screen.getByText('Old Signal')).toBeInTheDocument()
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Filter accounts' }),
      { target: { value: 'signal@example.com' } }
    )
    expect(screen.getByText('No matching accounts')).toBeInTheDocument()
    fireEvent.click(button('Reset'))
    expect(screen.getByText('Amber Signal')).toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('distinguishes a failed list from a list with no grants', async () => {
    open('beta', 'recover')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
    expect(screen.queryByText('No beta testers')).toBeNull()
    fireEvent.click(button('Try again'))
    expect(await screen.findByText('Amber Signal')).toBeInTheDocument()
  })
  it('points an empty list back to the directory', async () => {
    open('beta', 'empty')
    expect(await screen.findByText('No beta testers')).toBeInTheDocument()
    fireEvent.click(button('Find users'))
    await waitFor(() =>
      expect(
        screen.getByRole('searchbox', { name: 'Search users' })
      ).toHaveFocus()
    )
  })
  it.each(['admin', 'alpha', 'beta'] as const)(
    'shows the account before removing %s access and verifies the result',
    async (view) => {
      const { write, route, fetcher } = open(view)
      await openRemoval()
      expect(screen.getByRole('dialog')).toHaveTextContent(sample.email)
      fireEvent.click(button('Cancel'))
      expect(write).not.toHaveBeenCalled()
      await openRemoval()
      confirm()
      expect(
        await screen.findByText(/Removed .*Amber Signal/)
      ).toBeInTheDocument()
      expect(screen.getByText(/Removed .*Amber Signal/)).toHaveTextContent(
        sample.email
      )
      expect(write).toHaveBeenCalledExactlyOnceWith({ email: sample.email })
      expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
        route,
        route,
        route + '/remove',
        route
      ])
      expect(screen.queryByText('Amber Signal')).toBeNull()
    }
  )
  it('refuses to submit when the account changed after opening the list', async () => {
    const { write } = open('alpha', 'changed')
    await openRemoval()
    confirm()
    expect(await screen.findByRole('alert')).toHaveTextContent('changed')
    expect(write).not.toHaveBeenCalled()
    expect(await screen.findByText('changed@example.com')).toBeInTheDocument()
  })
  it.each(['interrupted', 'denied', 'notSaved', 'readback'] as const)(
    'does not claim completion if %s',
    async (mode) => {
      const { write } = open('beta', mode)
      await openRemoval()
      confirm()
      await waitFor(() =>
        expect(
          screen
            .getAllByRole('alert')
            .some((item) => item.textContent?.includes('Could not confirm'))
        ).toBe(true)
      )
      expect(
        screen.queryByText(/Internal diagnostic|Removed .*Amber Signal/)
      ).toBeNull()
      expect(write).toHaveBeenCalledTimes(1)
    }
  )
})
