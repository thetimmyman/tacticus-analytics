import {
  fireEvent,
  render,
  screen,
  within,
  act,
  waitFor
} from '@testing-library/react'
import { afterEach, describe, it, expect, vi } from 'vitest'
import Dashboard from '@/app/(public)/onboarding/dashboard/OnboardingDashboardClient'
import { setupExample, setupJob } from '@/app/components/ui/guild-setup.fixture'
import type { OnboardingDashboardProps } from '@/app/(public)/onboarding/dashboard/onboarding-dashboard-types'

const summary = {
  id: 'example-cluster',
  cluster_code: 'GROUP',
  display_name: 'Example Network',
  can_requeue: true,
  description: null,
  onboarding_completed: false
}
const imports = ['failed', 'processing', 'queued', 'completed', null] as const
const teams = imports.map((state, i) => ({
  guild_code: 'EX' + i,
  display_name: 'Example guild ' + i,
  enabled: true,
  onboarding_completed: state === 'completed',
  job: state ? setupJob(state, 'EX' + i) : null
}))
const base = setupExample({
  guild_mode: 'new_guild',
  role_intent: 'leader',
  sync_status: 'pending'
})
function open(overrides: Partial<OnboardingDashboardProps> = {}) {
  const view = render(
    <Dashboard
      {...base}
      initialCluster={summary}
      initialClusterGuilds={teams}
      {...overrides}
    />
  )
  const details = view.container.querySelector('details')!
  details.open = true
  fireEvent(details, new Event('toggle'))
  return details
}
function row(i: number) {
  return within(screen.getByRole('group', { name: 'Example guild ' + i }))
}
const btn = (name: string | RegExp) => screen.getByRole('button', { name })
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
describe('Cluster imports', () => {
  it('lists actual import states and distinguishes no import from a healthy guild flag', () => {
    open()
    expect(row(0).getByText('Failed')).toBeTruthy()
    expect(row(1).getByText('Processing')).toBeTruthy()
    expect(row(2).getByText('Queued')).toBeTruthy()
    expect(row(3).getByText('Completed')).toBeTruthy()
    expect(row(4).getByText('No import recorded')).toBeTruthy()
    expect(row(1).queryByRole('button')).toBeNull()
    expect(row(2).queryByRole('button')).toBeNull()
    expect(row(3).getByRole('button', { name: /Sync again/ })).toBeTruthy()
    expect(row(4).getByRole('button', { name: /Queue sync/ })).toBeTruthy()
  })
  it('limits requeue actions to owners and leaves the server to check who may add a guild', () => {
    open({ initialCluster: { ...summary, can_requeue: false } })
    expect(row(0).queryByRole('button')).toBeNull()
    expect(screen.getByText(/Only the cluster owner/)).toBeTruthy()
    expect(btn('Add and sync guild')).toBeTruthy()
  })
  it('retries only the named guild and shows the updated state', async () => {
    const post = vi.fn(async (url: string) =>
      url.endsWith('requeue-guild')
        ? Response.json({ success: true })
        : Response.json({
            progress: base.initialProgress,
            cluster: summary,
            clusterGuilds: [{ ...teams[0], job: setupJob('queued', 'EX0') }]
          })
    )
    vi.stubGlobal('fetch', post)
    open()
    fireEvent.click(btn('Retry sync for Example guild 0'))
    await waitFor(() => expect(row(0).getByText('Queued')).toBeTruthy())
    expect(post).toHaveBeenCalledWith(
      '/api/onboarding/cluster/requeue-guild',
      expect.objectContaining({
        body: JSON.stringify({ clusterCode: 'GROUP', guildCode: 'EX0' })
      })
    )
    expect(row(0).queryByRole('button')).toBeNull()
  })
  it.each(['cluster', 'guilds', 'imports'] as const)(
    'never treats a failed %s read as empty',
    (issue) => {
      open({
        initialClusterIssue: issue,
        initialCluster: issue === 'cluster' ? null : summary,
        initialClusterGuilds: issue === 'imports' ? teams : []
      })
      expect(screen.getByRole('alert').textContent).toContain('could not')
      expect(screen.queryByText('No guilds yet')).toBeNull()
      expect(
        screen.queryByRole('button', {
          name: /Create cluster|Add and sync guild|Retry sync/
        })
      ).toBeNull()
      expect(btn('Refresh cluster')).toBeTruthy()
    }
  )
  it('keeps a failed creation editable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ error: 'Already used' }, { status: 409 })
      )
    )
    open({ initialCluster: null, initialClusterGuilds: [] })
    fill('Cluster code', 'group')
    fill('Cluster name', 'Example Network')
    fireEvent.click(btn('Create cluster'))
    await screen.findByText(/cluster code is already in use/i)
    expect(
      (screen.getByLabelText('Cluster name') as HTMLInputElement).value
    ).toBe('Example Network')
  })
  it('blocks a duplicate code locally and clears the key after a successful addition', async () => {
    const post = vi.fn(async (url: string) =>
      url.endsWith('add-guild')
        ? Response.json({ success: true })
        : Response.json({
            progress: base.initialProgress,
            cluster: summary,
            clusterGuilds: teams
          })
    )
    vi.stubGlobal('fetch', post)
    open()
    fill('Guild code to add', 'ex0')
    fill('Guild display name', 'Example next')
    fill('Guild key for import', 'example-only')
    expect(screen.getByText(/already linked to this cluster/i)).toBeTruthy()
    expect((btn('Add and sync guild') as HTMLButtonElement).disabled).toBe(true)
    expect(post).not.toHaveBeenCalled()
    fill('Guild code to add', 'new')
    const field = screen.getByLabelText(
      'Guild key for import'
    ) as HTMLInputElement
    expect(field.form?.method).toBe('post')
    expect(field.type).toBe('password')
    fireEvent.click(btn('Add and sync guild'))
    await waitFor(() => expect(field.value).toBe(''))
    expect(post).toHaveBeenCalledTimes(2)
  })
  it('checks active imports only while the panel is open', async () => {
    vi.useFakeTimers()
    const job = vi.fn(async () =>
      Response.json({
        progress: base.initialProgress,
        cluster: summary,
        clusterGuilds: teams
      })
    )
    vi.stubGlobal('fetch', job)
    const details = open()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11000)
    })
    expect(job).toHaveBeenCalledTimes(1)
    details.open = false
    fireEvent(details, new Event('toggle'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000)
    })
    expect(job).toHaveBeenCalledTimes(1)
  })

  it('summarizes failed imports and keeps keyboard focus in the row after a retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('requeue-guild')
          ? Response.json({ success: true })
          : Response.json({
              progress: base.initialProgress,
              cluster: summary,
              clusterGuilds: [{ ...teams[0], job: setupJob('queued', 'EX0') }]
            })
      )
    )
    const details = open()
    expect(details.querySelector('summary')?.textContent).toContain('1 failed')
    const retry = btn('Retry sync for Example guild 0')
    retry.focus()
    fireEvent.click(retry)
    await waitFor(() => expect(row(0).getByText('Queued')).toBeTruthy())
    expect(document.activeElement).toBe(
      screen.getByRole('group', { name: 'Example guild 0' })
    )
    expect(details.querySelector('summary')?.textContent).not.toContain(
      'failed'
    )
  })
  it('keeps a rejected addition next to the submitted fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ error: 'Check details' }, { status: 400 })
      )
    )
    open()
    fill('Guild code to add', 'NEW')
    fill('Guild display name', 'New Example')
    fill('Guild key for import', 'example-only')
    fireEvent.click(btn('Add and sync guild'))
    const form = screen.getByRole('form', { name: 'Add a guild' })
    expect((await within(form).findByRole('alert')).textContent).toContain(
      'Could not add'
    )
    expect(
      (screen.getByLabelText('Guild code to add') as HTMLInputElement).value
    ).toBe('NEW')
  })
  it('brings the first new guild field into focus when creation succeeds', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('create-cluster')
          ? Response.json({ success: true })
          : Response.json({
              progress: base.initialProgress,
              cluster: summary,
              clusterGuilds: []
            })
      )
    )
    open({ initialCluster: null, initialClusterGuilds: [] })
    fill('Cluster code', 'group')
    fill('Cluster name', 'Example Network')
    fireEvent.click(btn('Create cluster'))
    const field = await screen.findByLabelText('Guild code to add')
    await waitFor(() => expect(document.activeElement).toBe(field))
  })
})
