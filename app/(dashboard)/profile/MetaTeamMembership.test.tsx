import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MetaTeamMembership } from './MetaTeamMembership'

afterEach(() => {
  vi.unstubAllGlobals()
})
const teams = [
  { id: 'alpha', team_name: 'Mechanical', description: 'Example composition' },
  { id: 'beta', team_name: 'Multi-hit' }
]
const self = { user_id: 'viewer', meta_team_id: 'alpha', source: 'self' }
const locked = {
  user_id: 'viewer',
  meta_team_id: 'beta',
  source: 'leader_override'
}
const receive = (body: object) => Response.json({ success: true, ...body })
function load(rows: object[]) {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(receive({ teams }))
    .mockResolvedValueOnce(receive({ rows }))
  vi.stubGlobal('fetch', send)
  render(<MetaTeamMembership userId="viewer" guildCode="EXAMPLE" />)
  return send
}
describe('Profile team membership', () => {
  it('shows the current member and keeps managed roles locked', async () => {
    const send = load([locked, { ...self, user_id: 'other' }])
    const active = await screen.findByRole('button', { name: /Multi-hit/ })
    expect(active.getAttribute('aria-pressed')).toBe('true')
    expect(active.hasAttribute('disabled')).toBe(true)
    expect(active.textContent).toMatch(/leader/i)
    fireEvent.click(active)
    expect(
      screen
        .getByRole('button', { name: /Mechanical/ })
        .getAttribute('aria-pressed')
    ).toBe('false')
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('adds and removes only a self-managed role with the same keys', async () => {
    const send = load([])
    send
      .mockResolvedValueOnce(receive({ row: self }))
      .mockResolvedValueOnce(receive({}))
    const button = await screen.findByRole('button', { name: /Mechanical/ })
    fireEvent.click(button)
    await waitFor(() =>
      expect(button.getAttribute('aria-pressed')).toBe('true')
    )
    const post = send.mock.calls[2]?.[1]
    expect(post?.method).toBe('POST')
    expect(JSON.parse(String(post?.body))).toEqual(self)
    fireEvent.click(button)
    await waitFor(() =>
      expect(button.getAttribute('aria-pressed')).toBe('false')
    )
    const remove = send.mock.calls[3]
    expect(remove?.[1]?.method).toBe('DELETE')
    expect(
      Object.fromEntries(
        new URL(String(remove?.[0]), 'https://example.invalid').searchParams
      )
    ).toEqual(self)
  })
  it('leaves a saved selection intact after a failed removal', async () => {
    const send = load([self])
    send.mockResolvedValueOnce(Response.json({}, { status: 503 }))
    const button = await screen.findByRole('button', { name: /Mechanical/ })
    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(button.getAttribute('aria-pressed')).toBe('true')
  })
  it('can retry after an incomplete reply without showing a misleading empty list', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(receive({ teams }))
      .mockResolvedValueOnce(receive({}))
      .mockResolvedValueOnce(receive({ teams }))
      .mockResolvedValueOnce(receive({ rows: [self] }))
    vi.stubGlobal('fetch', send)
    render(<MetaTeamMembership userId="viewer" guildCode="EXAMPLE" />)
    expect(await screen.findByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      (await screen.findByRole('button', { name: /Mechanical/ })).getAttribute(
        'aria-pressed'
      )
    ).toBe('true')
  })
})
