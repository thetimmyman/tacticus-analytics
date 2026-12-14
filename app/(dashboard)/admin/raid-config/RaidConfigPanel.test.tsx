import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { RaidConfigPanel } from './RaidConfigPanel'

const config = (scope: string, version: string) => ({
  id: `${scope}-${version}`,
  scope,
  game_version: version,
  first_pass_sequence: ['L1', 'L2', 'M1'],
  loop_sequence: ['L1', 'L2', 'M1'],
  loop_start_stage: 'L1',
  is_active: true,
  created_at: '2026-08-01T00:00:00.000Z',
  updated_at: '2026-08-01T00:00:00.000Z'
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('RaidConfigPanel', () => {
  it('renders guild overrides and defensively hides legacy global rows', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          configs: [config('global', 'retired'), config('TEST', '1.41')]
        })
      }))
    )

    render(<RaidConfigPanel />)

    await waitFor(() => {
      expect(screen.getByText(/1\.41.*TEST/)).toBeTruthy()
    })
    expect(screen.queryByText(/retired.*global/)).toBeNull()
    expect(
      screen.getByRole('heading', {
        name: 'Guild Raid Progression Overrides'
      })
    ).toBeTruthy()
    expect(screen.queryByText('Global Configs')).toBeNull()
  })

  it('shows an explicit empty state when no guild override exists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ configs: [] })
      }))
    )

    render(<RaidConfigPanel />)

    expect(
      await screen.findByText('No guild-specific overrides configured.')
    ).toBeTruthy()
  })
})

describe('Reviewing a progression change', () => {
  const active = config('TEST', '1.41')
  const candidate = {
    ...config('TEST', '1.42'),
    is_active: false,
    loop_sequence: ['L2', 'M1'],
    loop_start_stage: 'L2'
  }
  const guild = [active, candidate]
  function stub(records: unknown[], save = true) {
    const read = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT')
        return Response.json({ success: save }, { status: save ? 200 : 409 })
      const configs = records.shift()
      if (configs === undefined) throw Error('Interrupted read')
      return Response.json({ configs })
    })
    vi.stubGlobal('fetch', read)
    render(<RaidConfigPanel />)
    return read
  }
  const activate = () =>
    screen.findByRole('button', { name: 'Activate 1.42 for TEST' })
  const confirm = async () => {
    fireEvent.click(await activate())
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Activate override'
      })
    )
  }
  it('identifies the other active version and makes cancel a read-only choice', async () => {
    const calls = stub([guild])
    fireEvent.click(await activate())
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('all seasons')
    expect(dialog.textContent).toContain('1.41')
    expect(dialog.textContent).toContain('1.42')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls).toHaveBeenCalledTimes(1)
  })
  it('checks the affected guild and verifies the saved result', async () => {
    const saved = [
      { ...candidate, is_active: true },
      { ...active, is_active: false }
    ]
    const calls = stub([guild, guild, saved])
    await confirm()
    await screen.findByRole('button', { name: 'Deactivate 1.42 for TEST' })
    expect(calls).toHaveBeenCalledTimes(4)
    expect(calls).toHaveBeenNthCalledWith(
      3,
      '/api/admin/progression-config',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ id: candidate.id, is_active: true })
      })
    )
    expect(screen.getByText(/1.42 is active for TEST/)).toBeTruthy()
  })
  it('explains the fallback before deactivation', async () => {
    const calls = stub([
      guild,
      guild,
      [{ ...active, is_active: false }, candidate]
    ])
    fireEvent.click(
      await screen.findByRole('button', { name: 'Deactivate 1.41 for TEST' })
    )
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('each season')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Deactivate override' })
    )
    await screen.findByRole('button', { name: 'Activate 1.41 for TEST' })
    expect(calls).toHaveBeenNthCalledWith(
      3,
      '/api/admin/progression-config',
      expect.objectContaining({
        body: JSON.stringify({ id: active.id, is_active: false })
      })
    )
  })
  it('reloads a changed selection before sending a write', async () => {
    const calls = stub([
      guild,
      [{ ...active, game_version: '1.45' }, candidate]
    ])
    await confirm()
    expect((await screen.findByRole('alert')).textContent).toContain('changed')
    expect(calls).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/1.45.*TEST/)).toBeTruthy()
  })
  it('does not report a saved result if the active override disagrees', async () => {
    stub([guild, guild, guild])
    await confirm()
    expect((await screen.findByRole('alert')).textContent).toContain(
      'could not confirm'
    )
    expect(screen.queryByText(/1.42 is active/)).toBeNull()
  })
  it('requires a fresh read after a failed write and retains the season context', async () => {
    stub([guild, guild, guild], false)
    await confirm()
    await screen.findByRole('alert')
    expect(
      screen.queryByRole('button', { name: 'Activate 1.42 for TEST' })
    ).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await activate()
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('never offers an invalid path for activation', async () => {
    stub([[{ ...candidate, loop_start_stage: 'OTHER' }]])
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /invalid stage sequence/i
    )
    expect(screen.queryByRole('button', { name: /Activate 1.42/ })).toBeNull()
  })
  it('avoids showing an internal guild identifier even if the lookup fails', async () => {
    const code = '00000000-0000-4000-8000-000000000001'
    stub([[{ ...active, scope: code, guild_label: null }]])
    expect(await screen.findByText(/Guild name unavailable/)).toBeTruthy()
    expect(document.body.textContent).not.toContain(code)
    expect(screen.queryByRole('button', { name: /Deactivate/ })).toBeNull()
  })
  it('keeps a missing list distinct from a confirmed empty list', async () => {
    stub([null])
    await screen.findByRole('alert')
    expect(
      screen.queryByText('No guild-specific overrides configured.')
    ).toBeNull()
  })
})
