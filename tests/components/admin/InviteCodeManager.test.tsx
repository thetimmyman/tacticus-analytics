import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  render,
  screen,
  within,
  fireEvent,
  act,
  waitFor
} from '@testing-library/react'
import { InviteCodeManager } from '@/app/(dashboard)/admin/feature-releases/InviteCodeManager'

const GUILD = {
  guild_code: 'G1',
  guild_name: 'Guild One',
  cluster_code: null,
  member_count: 5,
  accounts_count: 3
}

const RECENT_CODE = {
  id: 'code-1',
  code: 'ABC123',
  player_id: 'p1',
  display_name: 'Player One',
  guild_code: 'G1',
  created_at: '2026-08-01T00:00:00Z',
  expires_at: '2099-01-01T00:00:00Z',
  used_at: null,
  revoked_at: null
}

const REDACTED_CODE = {
  ...RECENT_CODE,
  id: 'code-2',
  code: null,
  used_at: '2026-08-02T00:00:00Z'
}

function jsonResponse(body: unknown) {
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve(body)
  } as Response)
}

describe('InviteCodeManager DataTable migration', () => {
  beforeEach(() => {
    let revoked = false
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/api/admin/users/guilds')) {
          return jsonResponse({ guilds: [GUILD] })
        }
        if (url.includes('/api/admin/invite-codes/guild-members')) {
          return jsonResponse({ members: [] })
        }
        if (init?.method === 'DELETE') {
          revoked = true
          return jsonResponse({ success: true })
        }
        if (url.includes('/api/admin/invite-codes?guild_code=')) {
          if (revoked)
            return jsonResponse({
              codes: [
                {
                  ...RECENT_CODE,
                  revoked_at: '2026-08-21T12:04:00Z',
                  code: null
                },
                REDACTED_CODE
              ]
            })
          return jsonResponse({ codes: [RECENT_CODE, REDACTED_CODE] })
        }
        if (url.includes('/api/admin/invite-codes')) {
          return jsonResponse({ codes: [] })
        }
        return jsonResponse({})
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the Recent Invite Codes table headers in order and the first row', async () => {
    render(<InviteCodeManager />)

    const guildDropdownToggle = await screen.findByRole('button', {
      name: /select a guild/i
    })
    fireEvent.click(guildDropdownToggle)

    const guildOption = await screen.findByText('Guild One')
    fireEvent.click(guildOption)

    await screen.findByText('Recent Invite Codes')

    await waitFor(() => {
      expect(screen.getAllByRole('columnheader').length).toBe(5)
    })

    const headerCells = screen.getAllByRole('columnheader')
    expect(headerCells.map((cell) => cell.textContent)).toEqual([
      'Code',
      'Player',
      'Status',
      'Created',
      ''
    ])

    const rows = screen.getAllByRole('row')
    const firstDataRow = rows[1]
    if (!firstDataRow) throw new Error('expected a data row')
    expect(screen.queryByText('ABC123')).toBeNull()
    fireEvent.click(
      within(firstDataRow).getByRole('button', { name: /View code/ })
    )
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('ABC123')).toBeInTheDocument()
    expect(
      dialog.getByRole('button', { name: 'Copy invite code' })
    ).toBeEnabled()
    expect(within(firstDataRow).getByText('Player One')).toBeInTheDocument()
  })

  it('renders redacted historical codes without a copy control', async () => {
    render(<InviteCodeManager />)

    fireEvent.click(
      await screen.findByRole('button', { name: /select a guild/i })
    )
    fireEvent.click(await screen.findByText('Guild One'))

    // Both the card list and the table carry the label; the test asserts on the table row.
    const redacted = (await screen.findAllByText('Redacted')).find((el) =>
      el.closest('tr')
    )!
    const row = redacted.closest('tr')
    expect(row).not.toBeNull()
    expect(within(row!).queryByRole('button')).not.toBeInTheDocument()
    expect(within(row!).getByText('Used')).toBeInTheDocument()
  })

  it('keeps mobile invite revocation behind a named confirmation and checks the result', async () => {
    render(<InviteCodeManager />)
    fireEvent.click(
      await screen.findByRole('button', { name: /Select a guild/i })
    )
    fireEvent.click(await screen.findByText('Guild One'))
    const cards = await screen.findByTestId('datatable-mobile-cards')
    const revoke = within(cards).getByRole('button', {
      name: /Revoke invite code/
    })
    fireEvent.click(revoke)
    expect(screen.getByRole('dialog')).toHaveTextContent('Player One')
    expect(screen.getByRole('dialog')).toHaveTextContent('Guild One')
    expect(screen.getByRole('dialog')).not.toHaveTextContent('ABC123')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(fetch).not.toHaveBeenCalledWith(
      '/api/admin/invite-codes?id=code-1',
      expect.objectContaining({ method: 'DELETE' })
    )
    fireEvent.click(revoke)
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Revoke code'
      })
    )
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/admin/invite-codes?id=code-1',
        expect.objectContaining({ method: 'DELETE' })
      )
    )
    expect(await screen.findByText('Code revoked')).toBeInTheDocument()
    expect(screen.queryByText('ABC123')).toBeNull()
    expect(screen.queryByRole('button', { name: /Revoke invite/ })).toBeNull()
  })

  it('never requests any codes before a guild is chosen', async () => {
    render(<InviteCodeManager />)
    await screen.findByRole('button', { name: /Select a guild/i })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).not.toHaveBeenCalledWith('/api/admin/invite-codes')
  })
})

const MEMBER = {
  player_id: 'sample-player',
  display_name: 'Sample Pilot',
  role: 'leader',
  has_account: false,
  active_invite_code: null
}
const other = { ...GUILD, guild_code: 'G2', guild_name: 'Guild Two' }
const findButton = (name: RegExp) => screen.findByRole('button', { name })
async function choose(name: string) {
  fireEvent.click(await findButton(/Select a guild|Change guild/))
  fireEvent.click(await within(screen.getByRole('dialog')).findByText(name))
}
function setup(
  mode:
    | 'fresh'
    | 'switch'
    | 'claimed'
    | 'failed'
    | 'lag'
    | 'createError'
    | 'history'
    | 'expired'
    | 'stale'
    | 'twins'
    | 'soon'
) {
  let reads = 0
  let deliver!: (result: Response) => void
  const create = vi.fn((body: unknown) =>
    mode === 'createError'
      ? Response.json({ error: 'Unexpected details' }, { status: 503 })
      : Response.json({
          success: !!body,
          code: 'EXAMPLE001',
          expires_at: '2099-02-02T14:00:00Z'
        })
  )
  const api = vi.fn(async (input: string, init?: RequestInit) => {
    if (input.endsWith('/users/guilds'))
      return Response.json({ guilds: [GUILD, other] })
    if (init?.method === 'POST') return create(JSON.parse(String(init.body)))
    if (init?.method === 'DELETE') return Response.json({ success: true })
    if (input.includes('guild-members')) {
      reads++
      if (input.endsWith('G2'))
        return Response.json({
          members: [{ ...MEMBER, display_name: 'Second Pilot' }]
        })
      if (mode === 'switch' && reads === 1)
        return new Promise<Response>((resolve) => {
          deliver = resolve
        })
      if (mode === 'twins')
        return Response.json({
          members: [
            MEMBER,
            { ...MEMBER, role: 'member', player_id: 'another-player' }
          ]
        })
      if (mode === 'failed' && reads === 1)
        return Response.json({}, { status: 503 })
      return Response.json({
        members: [{ ...MEMBER, has_account: mode === 'claimed' && reads > 1 }]
      })
    }
    if (mode === 'soon')
      return Response.json({
        codes: [
          {
            ...RECENT_CODE,
            expires_at: new Date(Date.now() + 60000).toISOString()
          }
        ]
      })
    if (mode === 'lag')
      return Response.json({ codes: [{ ...RECENT_CODE, guild_code: 'G2' }] })
    if (mode === 'expired')
      return Response.json({
        codes: [{ ...RECENT_CODE, expires_at: '2020-01-01T17:00:00Z' }]
      })
    if (mode === 'history')
      return Response.json({
        codes: Array.from({ length: 100 }, (_, i) => ({
          ...RECENT_CODE,
          id: 'example-' + i,
          display_name: 'Player ' + (i + 1)
        }))
      })
    return Response.json({ codes: mode === 'stale' ? [RECENT_CODE] : [] })
  })
  vi.stubGlobal('fetch', api)
  render(<InviteCodeManager />)
  return {
    api,
    create,
    release: () => deliver(Response.json({ members: [MEMBER] }))
  }
}
describe('Guild-specific invite actions', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('ignores the old guild when its roster responds after a switch', async () => {
    const { api, release } = setup('switch')
    await choose('Guild One')
    await waitFor(() =>
      expect(
        api.mock.calls.some(([path]) =>
          path.includes('guild-members?guild_code=G1')
        )
      ).toBe(true)
    )
    await choose('Guild Two')
    expect(await screen.findByText('Second Pilot')).toBeInTheDocument()
    await act(async () => release())
    expect(screen.queryByText('Sample Pilot')).toBeNull()
    expect(screen.getByText('Second Pilot')).toBeInTheDocument()
  })
  it('offers an independent retry for unavailable members', async () => {
    setup('failed')
    await choose('Guild One')
    fireEvent.click(await findButton(/Retry members/))
    expect(await screen.findByText('Sample Pilot')).toBeInTheDocument()
  })
  it('rejects code history for a different guild', async () => {
    setup('lag')
    await choose('Guild One')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load recent invites'
    )
    expect(screen.queryByText('Player One')).toBeNull()
  })
  it('keeps expired values redacted even if a response included an old code', async () => {
    setup('expired')
    await choose('Guild One')
    expect((await screen.findAllByText('Expired')).length).toBeGreaterThan(0)
    expect(screen.queryByText('ABC123')).toBeNull()
    expect(screen.queryByRole('button', { name: /Revoke invite/ })).toBeNull()
  })
  it('lets admins reach all returned history and find the last player', async () => {
    setup('history')
    await choose('Guild One')
    fireEvent.click(await findButton(/Show all 100/))
    expect((await screen.findAllByText('Player 100')).length).toBeGreaterThan(0)
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search invite history' }),
      { target: { value: 'Player 100' } }
    )
    expect(screen.queryByText('Player 1')).toBeNull()
  })
  it.each(['fresh', 'claimed', 'createError'] as const)(
    'reviews creation and checks the roster first for %s',
    async (mode) => {
      const { create } = setup(mode)
      await choose('Guild One')
      fireEvent.click(await findButton(/Invite Sample Pilot/))
      expect(screen.getByRole('dialog')).toHaveTextContent('Guild One')
      expect(screen.getByRole('dialog')).toHaveTextContent('Sample Pilot')
      expect(create).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Create code' }))
      if (mode === 'claimed') {
        expect(await screen.findByRole('alert')).toHaveTextContent('changed')
        expect(create).not.toHaveBeenCalled()
      } else if (mode === 'createError') {
        expect(await screen.findByRole('alert')).toHaveTextContent(
          'Could not confirm'
        )
        expect(screen.queryByText(/Unexpected details/)).toBeNull()
      } else {
        expect(await screen.findByText('EXAMPLE001')).toBeInTheDocument()
        expect(create).toHaveBeenCalledExactlyOnceWith({
          player_id: 'sample-player',
          guild_code: 'G1',
          display_name: 'Sample Pilot',
          expires_hours: 168
        })
        fireEvent.click(screen.getByRole('button', { name: 'Done' }))
        expect(screen.queryByText('EXAMPLE001')).toBeNull()
      }
    }
  )
  it('handles duplicate names by role or exact ID lookup without displaying the internal values', async () => {
    setup('twins')
    await choose('Guild One')
    await screen.findAllByRole('button', { name: /Invite Sample Pilot/ })
    expect(screen.queryByText(/sample-player/)).toBeNull()
    expect(screen.queryByText(/another-player/)).toBeNull()
    expect(screen.getByText(/same name/i)).toBeInTheDocument()
    const search = screen.getByRole('searchbox', { name: 'Search members' })
    fireEvent.change(search, { target: { value: 'another-player' } })
    const selected = screen.getByRole('button', { name: /Invite Sample Pilot/ })
    expect(selected).toHaveAccessibleName(/member/)
    expect(screen.getByText(/Exact player ID match/)).toBeInTheDocument()
    fireEvent.click(selected)
    expect(screen.getByRole('dialog')).not.toHaveTextContent('another-player')
    expect(screen.getByRole('dialog')).toHaveTextContent('member')
  })
  it('hides a revealed code as soon as the page returns past expiry', async () => {
    setup('soon')
    await choose('Guild One')
    fireEvent.click(
      (await screen.findAllByRole('button', { name: /View code for/ }))[0]!
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('ABC123')
    const mock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 65000)
    try {
      fireEvent(document, new Event('visibilitychange'))
      expect(screen.getByRole('dialog')).not.toHaveTextContent('ABC123')
      expect(screen.getByRole('dialog')).toHaveTextContent('expired')
      expect(
        screen.queryByRole('button', { name: 'Copy invite code' })
      ).toBeNull()
    } finally {
      mock.mockRestore()
    }
  })
  it('flags a code which is still active after a revoke response', async () => {
    setup('stale')
    await choose('Guild One')
    fireEvent.click(
      (await screen.findAllByRole('button', { name: /Revoke invite code/ }))[0]!
    )
    fireEvent.click(screen.getByRole('button', { name: 'Revoke code' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not confirm'
    )
    expect(screen.queryByText('Code revoked')).toBeNull()
  })
})
