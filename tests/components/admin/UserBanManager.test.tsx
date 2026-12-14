import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import {
  BanUserDialog,
  BannedUsersTab,
  formatLocalDateTimeInputValue
} from '@/app/(dashboard)/admin/feature-releases/UserBanManager'
import type { UserResult } from '@/app/(dashboard)/admin/feature-releases/user-manager-shared'

const TARGET: UserResult = {
  id: 1,
  user_id: 'user-1',
  player_id: 'PLAYER-9',
  username: 'target',
  display_name: 'Target Player',
  email: 'target@example.com',
  guild_code: 'G1',
  cluster_code: null,
  role: 'member',
  is_app_admin: false,
  is_alpha_tester: false,
  is_beta_tester: false,
  discord_user_id: '123456789012345678',
  discord_username: 'target-discord',
  avatar_url: null,
  source: 'player_mapping'
}

describe('BanUserDialog', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lets an admin choose the durable identifiers applied to a ban', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          ban_group_id: 'sample-ban',
          bans: ['user_id', 'discord_user_id', 'player_id'].map(
            (subject_type, i) => ({
              id: 'ban-' + i,
              subject_type,
              ban_group_id: 'sample-ban'
            })
          ),
          unresolved: []
        })
    })
    vi.stubGlobal('fetch', fetchMock)
    const onBanned = vi.fn()

    render(
      <BanUserDialog target={TARGET} onClose={vi.fn()} onBanned={onBanned} />
    )

    expect(screen.getByLabelText(/App account/)).toBeChecked()
    expect(screen.getByLabelText(/Email address/)).toBeChecked()
    expect(screen.getByLabelText(/Discord identity/)).toBeChecked()
    expect(screen.getByLabelText(/Tacticus player/)).toBeChecked()

    fireEvent.click(screen.getByLabelText(/Email address/))
    fireEvent.change(screen.getByLabelText('Reason'), {
      target: { value: 'Repeated harassment' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Review ban' }))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toHaveTextContent('Until lifted')
    fireEvent.click(screen.getByRole('button', { name: 'Ban user' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    const [, init] = fetchMock.mock.calls[0]!
    expect(JSON.parse(String(init?.body))).toMatchObject({
      user_id: 'user-1',
      subject_types: ['user_id', 'discord_user_id', 'player_id'],
      reason: 'Repeated harassment'
    })
    expect(onBanned).toHaveBeenCalledWith(
      'Banned Target Player across 3 identifiers'
    )
  })

  it('disables identifiers the account does not have', () => {
    render(
      <BanUserDialog
        target={{
          ...TARGET,
          player_id: null,
          discord_user_id: null,
          discord_username: null
        }}
        onClose={vi.fn()}
        onBanned={vi.fn()}
      />
    )

    expect(screen.getByLabelText(/Discord identity/)).toBeDisabled()
    expect(screen.getByLabelText(/Tacticus player/)).toBeDisabled()
  })

  it('formats the expiry minimum as local wall-clock time', () => {
    expect(formatLocalDateTimeInputValue(new Date(2026, 7, 24, 13, 5))).toBe(
      '2026-08-24T13:05'
    )
  })
})

describe('BannedUsersTab', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads older history through the paginated ledger endpoint', async () => {
    const row = (id: string, group: string, reason: string) => ({
      id,
      ban_group_id: group,
      auth_user_id: 'user-1',
      subject_type: 'email',
      subject_value: `${id}@example.com`,
      reason,
      banned_by: 'admin-1',
      banned_at: '2026-08-24T12:00:00Z',
      expires_at: null,
      lifted_at: '2026-08-24T13:00:00Z',
      lifted_by: 'admin-1',
      lift_reason: 'Appeal accepted'
    })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            activeBans: [],
            historyBans: [row('old-1', 'group-1', 'First history page')],
            nextHistoryCursor: 'cursor-1',
            historyHasMore: true
          })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            activeBans: [],
            historyBans: [row('old-2', 'group-2', 'Second history page')],
            nextHistoryCursor: null,
            historyHasMore: false
          })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            activeBans: [],
            historyBans: [
              row('just-lifted', 'group-3', 'Lifted during pagination')
            ],
            nextHistoryCursor: 'refreshed-cursor',
            historyHasMore: true
          })
      })
    vi.stubGlobal('fetch', fetchMock)

    render(<BannedUsersTab refreshToken={0} onLifted={vi.fn()} />)
    await screen.findByText('No active bans.')
    fireEvent.click(screen.getByRole('button', { name: 'Show history' }))
    expect(await screen.findByText('First history page')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Load older history' }))
    expect(await screen.findByText('Second history page')).toBeInTheDocument()
    expect(
      await screen.findByText('Lifted during pagination')
    ).toBeInTheDocument()
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/admin/users/bans?history_limit=100&history_cursor=cursor-1',
      expect.objectContaining({ cache: 'no-store' })
    )
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/admin/users/bans?history_limit=100',
      expect.objectContaining({ cache: 'no-store' })
    )
  })
})

function row(id: string, group = 'sample-ban', ended = false) {
  return {
    id,
    ban_group_id: group,
    auth_user_id: 'example-id',
    subject_type: 'email',
    subject_value: id + '@example.com',
    reason: 'Example reason for ' + group,
    banned_at: '2025-01-02T12:34:00Z',
    banned_by: null,
    expires_at: null,
    lifted_at: ended ? '2025-05-02T12:00:00Z' : null,
    lifted_by: null,
    lift_reason: ended ? 'Example appeal' : null
  }
}
function page(
  activeBans: object[] = [],
  historyBans: object[] = [],
  cursor: string | null = null
) {
  return Response.json({
    activeBans,
    historyBans,
    historyHasMore: !!cursor,
    nextHistoryCursor: cursor
  })
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
describe('Ban review and history', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('preserves edits before confirmation, rejects a past expiry and sends local time as UTC', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        success: true,
        ban_group_id: 'sample-ban',
        bans: [row('sample')],
        unresolved: ['user_id', 'discord_user_id', 'player_id']
      })
    )
    vi.stubGlobal('fetch', fetcher)
    const done = vi.fn()
    render(<BanUserDialog target={TARGET} onBanned={done} onClose={vi.fn()} />)
    type('Reason', 'Example reason')
    type('Expires at', '2000-02-01T12:00')
    click('Review ban')
    expect(screen.getByRole('alert')).toHaveTextContent('future')
    type('Expires at', '2099-02-01T12:00')
    click('Review ban')
    click('Edit ban')
    expect(screen.getByLabelText('Reason')).toHaveValue('Example reason')
    expect(fetcher).not.toHaveBeenCalled()
    click('Review ban')
    click('Ban user')
    await waitFor(() =>
      expect(done).toHaveBeenCalledWith(
        expect.stringMatching(/unavailable/i),
        true
      )
    )
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toMatchObject({
      expires_at: new Date('2099-02-01T12:00').toISOString()
    })
  })

  it.each([500, 409, 200])(
    'does not announce success for an inconclusive response (%i)',
    async (status) => {
      const fetcher = vi
        .fn()
        .mockResolvedValue(
          Response.json({ error: 'raw diagnostic' }, { status })
        )
      vi.stubGlobal('fetch', fetcher)
      const done = vi.fn()
      const inspect = vi.fn()
      render(
        <BanUserDialog
          target={TARGET}
          onBanned={done}
          onClose={vi.fn()}
          onInspect={inspect}
        />
      )
      type('Reason', 'Pause access')
      click('Review ban')
      click('Ban user')
      const warning = await screen.findByRole('alert')
      expect(warning).not.toHaveTextContent('raw diagnostic')
      expect(done).not.toHaveBeenCalled()
      expect(screen.queryByRole('button', { name: 'Ban user' })).toBeNull()
      click('View bans')
      expect(inspect).toHaveBeenCalledOnce()
      expect(fetcher).toHaveBeenCalledTimes(1)
    }
  )

  it('distinguishes a failed load from no active bans and can retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({}))
        .mockResolvedValueOnce(page())
    )
    render(<BannedUsersTab refreshToken={0} onLifted={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load bans'
    )
    expect(screen.queryByText('No active bans.')).toBeNull()
    click('Try again')
    expect(await screen.findByText('No active bans.')).toBeInTheDocument()
  })

  it('reveals identifiers on demand, combines split groups and keeps history on an interrupted page', async () => {
    const older = row('older', 'archive', true)
    const latest = row('latest', 'archive', true)
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(page([], [latest], 'next'))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(page([], [latest], 'next'))
      .mockResolvedValueOnce(page([], [older]))
      .mockResolvedValueOnce(page([], [latest], 'next'))
    vi.stubGlobal('fetch', fetcher)
    render(<BannedUsersTab refreshToken={0} onLifted={vi.fn()} />)
    await screen.findByText('No active bans.')
    click('Show history')
    click('Load older history')
    expect(await screen.findByRole('alert')).toHaveTextContent('older')
    expect(screen.getByText('Example reason for archive')).toBeInTheDocument()
    click('Load older history')
    await screen.findByRole('button', { name: /Show 2 identifiers/ })
    expect(screen.getAllByText('Example reason for archive')).toHaveLength(1)
    expect(screen.queryByText('older@example.com')).toBeNull()
    click(/Show 2 identifiers/)
    expect(screen.getByText('older@example.com')).toBeInTheDocument()
    expect(screen.getByText('latest@example.com')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lift ban' })).toBeNull()
  })

  it.each(['success', 'changed', 'retained', 'interrupted', 'wrongCount'])(
    'verifies a grouped lift (%s)',
    async (mode) => {
      const rows = [row('first'), row('second')]
      let reads = 0
      const posted = vi.fn((body: unknown) =>
        Response.json({
          success: !!body,
          liftedCount: mode === 'wrongCount' ? 1 : 2
        })
      )
      const fetcher = vi.fn((path: string, init?: RequestInit) => {
        if (path.endsWith('/lift'))
          return posted(JSON.parse(String(init?.body)))
        reads++
        if (reads === 2 && mode === 'changed') return page([row('changed')])
        if (reads >= 3 && mode === 'interrupted')
          return Response.json({}, { status: 503 })
        return page(reads >= 3 && mode !== 'retained' ? [] : rows)
      })
      vi.stubGlobal('fetch', fetcher)
      const done = vi.fn()
      render(<BannedUsersTab refreshToken={0} onLifted={done} />)
      await screen.findByText('Example reason for sample-ban')
      click('Lift ban')
      expect(screen.getByRole('dialog')).toHaveTextContent('first@example.com')
      expect(screen.getByRole('dialog')).toHaveTextContent('second@example.com')
      click('Cancel')
      expect(posted).not.toHaveBeenCalled()
      click('Lift ban')
      type('Reason for lifting', 'Appeal')
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Confirm lift'
        })
      )
      if (mode === 'success') {
        await waitFor(() =>
          expect(done).toHaveBeenCalledWith('Lifted ban across 2 identifiers')
        )
        expect(posted).toHaveBeenCalledExactlyOnceWith({
          ban_group_id: 'sample-ban',
          lift_reason: 'Appeal'
        })
        expect(await screen.findByText('No active bans.')).toBeInTheDocument()
      } else {
        expect(await screen.findByRole('alert')).toHaveTextContent(
          mode === 'changed' ? /changed/ : /Could not confirm/
        )
        expect(posted).toHaveBeenCalledTimes(mode === 'changed' ? 0 : 1)
        expect(done).not.toHaveBeenCalled()
      }
    }
  )
})
