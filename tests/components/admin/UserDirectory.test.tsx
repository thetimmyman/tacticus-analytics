import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { UserManager } from '@/app/(dashboard)/admin/feature-releases/UserManager'

const account = (name: string, id: number) => ({
  display_name: name,
  id,
  user_id: 'sample-' + id,
  email: 'sample' + id + '@example.com',
  is_app_admin: false,
  is_alpha_tester: false,
  is_beta_tester: false,
  role: 'member',
  guild_code: 'SAMPLE',
  source: 'player_mapping'
})
const first = account('Beacon', 1)
const second = account('Relay', 2)
const unlinked = { ...account('Unlinked', 3), user_id: null, email: null }
function result(
  users: object[] = [first, second, unlinked],
  total = users.length
) {
  return Response.json({ users, total })
}
function directory(
  find: (params: URLSearchParams) => Response | Promise<Response> = () =>
    result(),
  post: () => Response | Promise<Response> = () =>
    Response.json({
      success: true,
      successCount: 2,
      errorCount: 0,
      totalProcessed: 2
    })
) {
  const reads = vi.fn(find)
  const writes = vi.fn((body: unknown) => {
    void body
    return post()
  })
  const fetcher = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/admin/users/guilds')
      return Response.json({
        guilds: [{ guild_code: 'SAMPLE', guild_name: 'Sample guild' }]
      })
    if (url.startsWith('/api/admin/users/search?'))
      return reads(new URLSearchParams(url.split('?')[1]))
    if (url === '/api/admin/users/bulk')
      return writes(JSON.parse(String(init?.body)))
    return Response.json({}, { status: 400 })
  })
  vi.stubGlobal('fetch', fetcher)
  render(<UserManager />)
  return { reads, writes, fetcher }
}
function search(value: string) {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search users' }), {
    target: { value }
  })
}
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }))
const select = async () =>
  fireEvent.click(
    await screen.findByRole('checkbox', { name: /Select Beacon/ })
  )

afterEach(() => vi.unstubAllGlobals())

describe('Admin directory', () => {
  it('loads just the directory and its guild options, keeping unlinked users visible', async () => {
    const { fetcher } = directory()
    expect(await screen.findByText('Unlinked')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Select Unlinked/)).toBeNull()
    expect(screen.getByText('No account')).toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
  it('clears the selection as soon as a new query is typed and ignores late responses', async () => {
    let release!: (response: Response) => void
    const { reads } = directory((params) =>
      params.get('q') === 'slow'
        ? new Promise((resolve) => {
            release = resolve
          })
        : params.get('q')
          ? result([second])
          : result()
    )
    await select()
    expect(screen.getByRole('button', { name: 'Review 1' })).toBeInTheDocument()
    search('slow')
    expect(screen.queryByText('Beacon')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Review 1' })).toBeNull()
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2))
    search('next')
    expect(await screen.findByText('Relay')).toBeInTheDocument()
    await act(async () => {
      release(result([first]))
    })
    expect(screen.queryByText('Beacon')).toBeNull()
    expect(screen.getByText('Relay')).toBeInTheDocument()
  })
  it('never treats an incomplete query as a request for everyone', async () => {
    const { reads } = directory()
    await screen.findByText('Relay')
    search('x')
    expect(screen.getByText(/at least 2 characters/i)).toBeInTheDocument()
    expect(screen.queryByText('Relay')).toBeNull()
    expect(reads).toHaveBeenCalledTimes(1)
    click('Reset')
    expect(await screen.findByText('Relay')).toBeInTheDocument()
  })
  it('paginates and returns to the first page for a changed filter', async () => {
    const { reads } = directory((params) =>
      params.has('role')
        ? result([first])
        : params.get('offset') === '25'
          ? result([second], 26)
          : result(
              Array.from({ length: 25 }, (_, i) =>
                account('Pilot ' + i, i + 1)
              ),
              26
            )
    )
    await screen.findByText('Pilot 24')
    fireEvent.click(screen.getByRole('checkbox', { name: /Select Pilot 0/ }))
    click('Next page')
    expect(await screen.findByText('Relay')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Review/ })).toBeNull()
    fireEvent.change(screen.getByLabelText('Guild role'), {
      target: { value: 'member' }
    })
    expect(await screen.findByText('Beacon')).toBeInTheDocument()
    expect(reads.mock.calls.at(-1)?.[0].get('offset')).toBe('0')
    expect(reads.mock.calls.at(-1)?.[0].get('role')).toBe('member')
  })
  it('reports an unavailable read, retries and distinguishes an empty list', async () => {
    let ok = false
    directory(() =>
      ok ? result([]) : Response.json({ users: [] }, { status: 503 })
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load users'
    )
    expect(screen.queryByText('No matching users')).toBeNull()
    ok = true
    click('Try again')
    expect(await screen.findByText('No matching users')).toBeInTheDocument()
  })
  it('keeps the change tied to the exact roster of accounts reviewed, even for a whole guild', async () => {
    const { writes } = directory()
    await screen.findByText('Beacon')
    fireEvent.change(screen.getByLabelText('Guild'), {
      target: { value: 'SAMPLE' }
    })
    expect(await screen.findByText('Relay')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Review/ })).toBeNull()
    click('Select guild accounts')
    click('Review 2')
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('Beacon')).toBeInTheDocument()
    expect(dialog.getByText('Relay')).toBeInTheDocument()
    expect(dialog.queryByText('Unlinked')).toBeNull()
    click('Cancel')
    expect(writes).not.toHaveBeenCalled()
    click('Review 2')
    fireEvent.change(screen.getByLabelText('Access level'), {
      target: { value: 'beta_tester' }
    })
    fireEvent.change(screen.getByLabelText('Notes'), {
      target: { value: 'New group' }
    })
    click('Grant beta access')
    await screen.findByText(/Beta access granted to 2 accounts/)
    expect(writes).toHaveBeenCalledExactlyOnceWith({
      action: 'add',
      role_type: 'beta_tester',
      user_ids: ['sample-1', 'sample-2'],
      notes: 'New group'
    })
  })
  it('explains an unchanged target rather than overwriting existing tester notes', async () => {
    const { writes } = directory(() =>
      result([{ ...first, is_alpha_tester: true }])
    )
    await select()
    click('Review 1')
    expect(
      screen.getByRole('button', { name: 'Grant alpha access' })
    ).toBeDisabled()
    expect(screen.getByText('Already granted')).toBeInTheDocument()
    expect(writes).not.toHaveBeenCalled()
  })
  it('avoids reporting expired access as renewed by a notes-only update', async () => {
    directory(() => result([{ ...first, expired: ['beta_tester'] }]))
    await select()
    click('Review 1')
    fireEvent.change(screen.getByLabelText('Access level'), {
      target: { value: 'beta_tester' }
    })
    expect(
      screen.getByRole('button', { name: 'Grant beta access' })
    ).toBeDisabled()
    expect(screen.getByText(/Remove the expired entry/)).toBeInTheDocument()
  })
  it('keeps the current administrator and unlinked profiles out of administrator changes', async () => {
    const { writes } = directory(() =>
      result([
        { ...first, is_self: true, is_app_admin: true },
        { ...second, source: 'auth_only', id: null }
      ])
    )
    await screen.findByText('Beacon')
    click('Select page')
    click('Review 2')
    fireEvent.change(screen.getByLabelText('Access level'), {
      target: { value: 'admin' }
    })
    expect(
      screen.getByRole('button', { name: 'Grant admin access' })
    ).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Action'), {
      target: { value: 'remove' }
    })
    expect(
      screen.getByRole('button', { name: 'Remove admin access' })
    ).toBeDisabled()
    expect(screen.getByText('Your own account')).toBeInTheDocument()
    expect(writes).not.toHaveBeenCalled()
  })
  it.each([
    [
      () =>
        Response.json({
          success: false,
          totalProcessed: 2,
          successCount: 1,
          errorCount: 1,
          errors: ['sample diagnostic']
        }),
      /1 of 2.*confirmed/
    ],
    [
      () =>
        Response.json({
          success: true,
          totalProcessed: 1,
          successCount: 1,
          errorCount: 0
        }),
      /Could not confirm/
    ],
    [
      () => Response.json({ message: 'sample diagnostic' }, { status: 500 }),
      /Could not confirm/
    ],
    [() => Promise.reject(new Error('sample diagnostic')), /Could not confirm/]
  ] as const)(
    'distinguishes incomplete changes from success',
    async (post, message) => {
      const { writes } = directory(() => result(), post)
      await screen.findByText('Beacon')
      click('Select page')
      click('Review 2')
      click('Grant alpha access')
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.queryByText(/sample diagnostic/)).toBeNull()
      expect(screen.queryByText(/Alpha access granted/)).toBeNull()
      expect(writes).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('button', { name: /Review/ })).toBeNull()
    }
  )
})
