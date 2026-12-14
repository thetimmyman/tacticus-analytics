import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Dashboard from '@/app/(public)/onboarding/dashboard/OnboardingDashboardClient'
import {
  setupExample,
  setupJob,
  sampleGuild
} from '@/app/components/ui/guild-setup.fixture'
import type { OnboardingDashboardProps } from '@/app/(public)/onboarding/dashboard/onboarding-dashboard-types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => ({}) }))
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const link = (name: string) => screen.getByRole('link', { name })
const invite = () => screen.queryByRole('link', { name: 'Enter invite code' })
const path = () => screen.getByRole('list', { name: 'Setup progress' })
const step = () => path().querySelector('[aria-current="step"]')?.textContent
function mount(props: OnboardingDashboardProps) {
  return render(<Dashboard {...props} />)
}
function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Guild setup', () => {
  it('keeps the guild fixed during player verification and restores focus on rejection', async () => {
    let release!: (response: Response) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve
          })
      )
    )
    mount({
      ...setupExample(sampleGuild),
      guildAwaitingFirstClaim: true,
      canSelfClaimSeat: true
    })
    const field = screen.getByLabelText('Player API key')
    fireEvent.change(field, { target: { value: 'synthetic' } })
    fireEvent.click(button('Link my profile'))
    expect((button('Change guild') as HTMLButtonElement).disabled).toBe(true)
    expect((button('Refresh') as HTMLButtonElement).disabled).toBe(true)
    await act(async () => {
      release(response({ error: { message: 'Try another key.' } }, 400))
    })
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(field)
    expect((button('Change guild') as HTMLButtonElement).disabled).toBe(false)
  })
  it('brings the requested guild key into focus after a sync challenge', async () => {
    const state = setupExample({ ...sampleGuild, sync_status: 'pending' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/data-sync/start')
          ? response({ error: { code: 'GUILD_ATTESTATION_REQUIRED' } }, 409)
          : response({ progress: state.initialProgress })
      )
    )
    mount(state)
    fireEvent.click(button('Start data sync'))
    const field = await screen.findByLabelText('Guild API key for sync')
    expect(document.activeElement).toBe(field)
    expect((button('Start data sync') as HTMLButtonElement).disabled).toBe(true)
    expect((field as HTMLInputElement).form?.method).toBe('post')
  })
  it('respects a new keyboard destination while the sync response is pending', async () => {
    const state = setupExample({ ...sampleGuild, sync_status: 'pending' })
    let release!: (value: Response) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) =>
        path.endsWith('/data-sync/start')
          ? new Promise<Response>((resolve) => {
              release = resolve
            })
          : response({ progress: state.initialProgress })
      )
    )
    render(
      <>
        <Dashboard {...state} />
        <button type="button">Read setup guide</button>
      </>
    )
    fireEvent.click(button('Start data sync'))
    const guide = button('Read setup guide')
    guide.focus()
    await act(async () => {
      release(response({ error: { code: 'GUILD_ATTESTATION_REQUIRED' } }, 409))
    })
    expect(screen.getByLabelText('Guild API key for sync')).toBeEnabled()
    expect(document.activeElement).toBe(guide)
  })

  it('puts the active guild task first without a disabled sync or profile form', () => {
    mount(setupExample())
    expect(
      screen.getByRole('heading', { level: 1, name: 'Guild setup' })
    ).toBeTruthy()
    expect(within(path()).getAllByRole('listitem')).toHaveLength(3)
    expect(step()).toMatch(/Guild/)
    expect(button('Join Existing Guild').getAttribute('aria-pressed')).toBe(
      'true'
    )
    expect(button('Register New Guild').getAttribute('aria-pressed')).toBe(
      'false'
    )
    expect(screen.queryByRole('button', { name: 'Start data sync' })).toBeNull()
    expect(screen.queryByLabelText('Player API key')).toBeNull()
    expect(link('Enter invite code').getAttribute('href')).toBe(
      '/onboarding/claim'
    )
  })
  it('protects registration input and describes the access required before submitting', () => {
    mount(
      setupExample({
        guild_mode: 'new_guild',
        role_intent: 'leader',
        sync_status: 'pending'
      })
    )
    const key = screen.getByLabelText(
      'Guild leader API key'
    ) as HTMLInputElement
    expect(key.type).toBe('password')
    expect(key.form?.method).toBe('post')
    expect(key.getAttribute('aria-describedby')).toBeTruthy()
    expect(
      document.getElementById(key.getAttribute('aria-describedby')!)
        ?.textContent
    ).toMatch(/Guild Raid/)
    expect(button('Register guild')).toBeTruthy()
    expect(screen.queryByLabelText('Cluster name')).toBeNull()
  })
  it('counts only completed prerequisites and never presents a claim before the roster is ready', () => {
    mount({
      ...setupExample({
        ...sampleGuild,
        sync_status: 'syncing',
        sync_progress: 37,
        sync_records_synced: 11
      }),
      guildAwaitingFirstClaim: true,
      canSelfClaimSeat: true,
      initialJob: setupJob('processing')
    })
    expect(step()).toMatch(/Data sync/)
    expect(
      screen
        .getByRole('progressbar', { name: 'Import progress' })
        .getAttribute('aria-valuenow')
    ).toBe('37')
    expect(screen.queryByRole('button', { name: 'Start data sync' })).toBeNull()
    expect(screen.queryByLabelText('Player API key')).toBeNull()
    expect(invite()).toBeNull()
    expect(screen.queryByLabelText('Guild code')).toBeNull()
    expect(screen.getByText(/Checking every 10 seconds/)).toBeTruthy()
  })
  it('does not announce completion for a linked player when a required import failed', () => {
    mount({
      ...setupExample({
        ...sampleGuild,
        sync_status: 'failed',
        sync_error_message: 'Try again later.',
        profile_status: 'complete'
      }),
      initialJob: setupJob('failed')
    })
    expect(screen.queryByText('Onboarding complete')).toBeNull()
    expect(
      screen.getAllByRole('button', { name: /start data sync|retry sync/i })
    ).toHaveLength(1)
    expect(button('Retry sync')).toBeTruthy()
    expect(step()).toMatch(/Data sync/)
  })
  it('keeps job details scoped to the selected guild, leaving a stale failure behind', () => {
    mount({
      ...setupExample({ ...sampleGuild, sync_status: 'pending' }),
      initialJob: setupJob('failed', 'OTHER')
    })
    expect(button('Start data sync')).toBeTruthy()
    expect(screen.queryByText(/did not respond/)).toBeNull()
  })
  it('skips an unnecessary import and keeps the invite and edit paths separate', () => {
    mount(setupExample(sampleGuild))
    expect(step()).toMatch(/Profile/)
    expect(link('Enter invite code').getAttribute('href')).toBe(
      '/onboarding/claim'
    )
    fireEvent.click(button('Change guild'))
    expect(screen.getByLabelText('Guild code')).toBeTruthy()
    expect(invite()).toBeNull()
    fireEvent.click(button('Cancel'))
    expect(link('Enter invite code')).toBeTruthy()
  })
  it('returns to the same edit form after a failure without clearing what was typed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/guild/start')
          ? response({ error: 'Try that code again' }, 404)
          : response({
              progress: setupExample({
                guild_status: 'failed',
                guild_error_message: 'Try that code again'
              }).initialProgress
            })
      )
    )
    mount(setupExample())
    fireEvent.change(screen.getByLabelText('Guild code'), {
      target: { value: 'entry' }
    })
    fireEvent.click(button('Save guild'))
    await screen.findByText('Guild setup failed')
    expect(
      (screen.getByLabelText('Guild code') as HTMLInputElement).value
    ).toBe('ENTRY')
  })
  it('prevents a previous guild claim from reappearing when the new progress lookup fails', async () => {
    const state = setupExample(sampleGuild)
    const next = {
      ...state.initialProgress,
      guild_code: 'NEW',
      guild_name: 'Example Second'
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/guild/start')
          ? response({ progress: next })
          : response({}, 503)
      )
    )
    mount({ ...state, guildAwaitingFirstClaim: true, canSelfClaimSeat: true })
    expect(button('Link my profile')).toBeTruthy()
    fireEvent.click(button('Change guild'))
    fireEvent.change(screen.getByLabelText('Guild code'), {
      target: { value: 'new' }
    })
    fireEvent.click(button('Save guild'))
    await screen.findByText(/Could not refresh/)
    expect(screen.queryByLabelText('Player API key')).toBeNull()
    expect(screen.getByText(/Checking how you can claim/)).toBeTruthy()
    expect(button('Refresh')).toBeTruthy()
  })
  it('keeps an in-flight check from being overtaken by a slower scheduled check', async () => {
    vi.useFakeTimers()
    let release!: (response: Response) => void
    const pending = new Promise<Response>((resolve) => {
      release = resolve
    })
    const request = vi.fn(() => pending)
    vi.stubGlobal('fetch', request)
    const state = setupExample({ ...sampleGuild, sync_status: 'syncing' })
    mount(state)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31000)
    })
    expect(request).toHaveBeenCalledTimes(1)
    await act(async () => {
      release(
        response({
          progress: { ...state.initialProgress, sync_status: 'complete' }
        })
      )
      await pending
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000)
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(step()).toMatch(/Profile/)
  })
  it('offers one destination for each next task once all steps are complete', () => {
    mount(
      setupExample({
        ...sampleGuild,
        profile_status: 'complete',
        player_name: 'Example Player'
      })
    )
    expect(screen.getAllByText('Onboarding complete')).toHaveLength(1)
    expect(step()).toBeUndefined()
    expect(link('Open dashboard').getAttribute('href')).toBe('/home')
    expect(link('Raid analytics').getAttribute('href')).toBe('/dashboard')
    expect(link('Manage profile').getAttribute('href')).toBe('/profile')
    expect(screen.queryByRole('button', { name: 'Start data sync' })).toBeNull()
  })
})
