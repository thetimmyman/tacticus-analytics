import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/tests/utils/render'
import MyTeamsPanel from './MyTeamsPanel'
import {
  parsePersonalTeamBody,
  type PersonalTeam
} from '@/app/lib/war/personal-teams'

const team = (n: number, extra: Partial<PersonalTeam> = {}): PersonalTeam => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  side: 'defense',
  name: `Wall ${n}`,
  priority: null,
  notes: null,
  heroes: [{ unitId: `hero${n}`, role: 'core' }],
  linePosition: null,
  updatedAt: '2026-01-01T00:00:00Z',
  ...extra
})

describe('MyTeamsPanel', () => {
  let teams: PersonalTeam[]
  let calls: Array<{ method: string; url: string; body: unknown }>
  let failNext: boolean

  beforeEach(() => {
    teams = [
      team(1, { linePosition: 1 }),
      team(2, { linePosition: 2 }),
      team(3),
      team(4, { side: 'offense', name: 'Strike four' })
    ]
    calls = []
    failNext = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        const body = init?.body ? JSON.parse(String(init.body)) : undefined
        if (method !== 'GET') calls.push({ method, url, body })
        if (method !== 'GET' && failNext) {
          return new Response(JSON.stringify({ error: 'Nope' }), {
            status: 500
          })
        }
        if (method === 'PUT' && body) {
          const ids = body.teamIds as string[]
          teams = teams.map((t) => ({
            ...t,
            linePosition: ids.includes(t.id) ? ids.indexOf(t.id) + 1 : null
          }))
        }
        if (method === 'DELETE') {
          const id = new URL(url, 'http://x').searchParams.get('id')
          teams = teams.filter((t) => t.id !== id)
        }
        return new Response(JSON.stringify({ teams, ok: true }), {
          status: 200
        })
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const renderPanel = () =>
    renderWithProviders(
      <MyTeamsPanel
        catalog={undefined}
        getHeroById={() => undefined}
        rosterStatus="ready"
      />
    )

  it('lists the defense line in order', async () => {
    renderPanel()
    const list = await screen.findByRole('list', { name: 'Defense line order' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.textContent).toContain('Wall 1')
    expect(rows[1]!.textContent).toContain('Wall 2')
  })

  it('moves a team with the keyboard and keeps focus on the same control', async () => {
    const user = userEvent.setup()
    renderPanel()
    const down = await screen.findByRole('button', { name: 'Move Wall 1 down' })
    down.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]).toMatchObject({
      method: 'PUT',
      body: { teamIds: [team(2).id, team(1).id] }
    })
    // Wall 1 is now last: its down button is disabled, so focus moves to its up button.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Move Wall 1 up' })
      )
    )
  })

  it('cannot move the first team up or the last team down', async () => {
    renderPanel()
    const first = (await screen.findByRole('button', {
      name: 'Move Wall 1 up'
    })) as HTMLButtonElement
    expect(first.disabled).toBe(true)
    expect(
      (
        screen.getByRole('button', {
          name: 'Move Wall 2 down'
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
  })

  it('adds a defense team to the end of the line', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(await screen.findByRole('button', { name: /Wall 3/ }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]!.body).toEqual({
      teamIds: [team(1).id, team(2).id, team(3).id]
    })
  })

  it('removes a team from the line without deleting it', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(
      await screen.findByRole('button', { name: 'Remove Wall 1 from the line' })
    )
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]).toMatchObject({
      method: 'PUT',
      body: { teamIds: [team(2).id] }
    })
  })

  it('shows the failure and restores the order when a save fails', async () => {
    const user = userEvent.setup()
    renderPanel()
    const down = await screen.findByRole('button', { name: 'Move Wall 1 down' })
    failNext = true
    await user.click(down)
    expect((await screen.findByRole('alert')).textContent).toContain('Nope')
    const rows = within(
      screen.getByRole('list', { name: 'Defense line order' })
    ).getAllByRole('listitem')
    expect(rows[0]!.textContent).toContain('Wall 1')
  })

  it('asks before deleting a team, then deletes it', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(await screen.findByRole('radio', { name: /Defense/ }))
    await user.click(screen.getByRole('button', { name: 'Delete Wall 3' }))
    expect(calls).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]!.method).toBe('DELETE')
    expect(calls[0]!.url).toContain(`id=${team(3).id}`)
  })

  it('edits personal notes without sending the locked side or shared fields', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(
      await screen.findByRole('button', { name: 'Edit Strike four' })
    )
    const dialog = within(await screen.findByRole('dialog'))
    await user.type(dialog.getByLabelText('Notes'), 'Bring support')
    await user.click(dialog.getByRole('button', { name: 'Save team' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]?.method).toBe('PATCH')
    const body = calls[0]!.body
    expect(body).toMatchObject({ id: team(4).id, notes: 'Bring support' })
    expect(body).not.toHaveProperty('use_against')
    expect(parsePersonalTeamBody(body, 'update', (id) => id)).toMatchObject({
      name: 'Strike four',
      notes: 'Bring support'
    })
  })

  it('allows the last completed line change to be undone', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(
      await screen.findByRole('button', { name: 'Move Wall 1 down' })
    )
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(calls).toHaveLength(2))
    expect(calls[1]!.body).toEqual({ teamIds: [team(1).id, team(2).id] })
    const list = within(
      screen.getByRole('list', { name: 'Defense line order' })
    )
    await waitFor(() =>
      expect(list.getAllByRole('listitem')[0]?.textContent).toContain('Wall 1')
    )
  })

  it('keeps a delete failure in its confirmation without replaying a past reorder', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(
      await screen.findByRole('button', { name: 'Move Wall 1 down' })
    )
    await screen.findByRole('button', { name: 'Undo' })
    failNext = true
    await user.click(screen.getByRole('button', { name: 'Delete Strike four' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = within(screen.getByRole('dialog'))
    expect((await dialog.findByRole('alert')).textContent).toContain('Nope')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    failNext = false
    await user.click(dialog.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls.map((c) => c.method)).toEqual(['PUT', 'DELETE', 'DELETE'])
  })

  it('shows an empty state with guidance', async () => {
    teams = []
    renderPanel()
    expect(await screen.findByText('No teams yet')).toBeTruthy()
    expect(screen.getByText(/Save a defense team in My teams/)).toBeTruthy()
  })

  it('shows a retryable error when the teams cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 500 }))
    )
    renderPanel()
    expect(
      await screen.findByText(
        'Your teams could not be loaded',
        {},
        { timeout: 5000 }
      )
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: /Retry/ })).toBeTruthy()
  })
})
