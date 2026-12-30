import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import {
  replaceProfileUrl,
  settleProfileHistory
} from '@/tests/helpers/profile-history'
import { ProfileSections } from './ProfileSections'
import { LifetimeStats } from './LifetimeStats'
import { MentionsReceivedChart } from './MentionsReceivedChart'

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await replaceProfileUrl('/profile')
})

function settings({ local = false, required = false } = {}) {
  return (
    <ProfileSections
      linkRequired={required}
      overview={
        <div id="api-key" tabIndex={-1}>
          API access
        </div>
      }
      game={<input aria-label="Draft preference" />}
      appearance={<h2>Choose a theme</h2>}
      access={
        local ? null : (
          <>
            <div id="connected-accounts" tabIndex={-1}>
              Connect accounts
            </div>
            <div id="two-factor">Two factors</div>
          </>
        )
      }
      privacy={<h2>Export data</h2>}
    />
  )
}
describe('Personal settings', () => {
  it('opens the named section from a shortcut and preserves the selected season and unfinished edits', async () => {
    const user = userEvent.setup()
    await replaceProfileUrl('/profile?season=112#connected-accounts', {
      season: '112'
    })
    render(settings())
    await waitFor(() =>
      expect(
        screen
          .getByRole('tab', { name: /Access/ })
          .getAttribute('aria-selected')
      ).toBe('true')
    )
    expect(screen.getByRole('tabpanel').textContent).toContain(
      'Connect accounts'
    )
    await user.click(screen.getByRole('tab', { name: /Game/ }))
    await act(settleProfileHistory)
    await user.type(screen.getByLabelText('Draft preference'), 'keep')
    await user.click(screen.getByRole('tab', { name: /Theme/ }))
    expect(window.location.search).toBe('?season=112')
    expect(window.location.hash).toBe('#appearance')
    expect(window.history.state.season).toBe('112')
    expect(screen.getByRole('tabpanel').textContent).toContain('Choose a theme')
    await user.click(screen.getByRole('tab', { name: /Game/ }))
    expect(
      (screen.getByLabelText('Draft preference') as HTMLInputElement).value
    ).toBe('keep')
    act(() => {
      window.history.replaceState({}, '', '/profile#api-key')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() =>
      expect(screen.getByRole('tabpanel').textContent).toContain('API access')
    )
  })
  it('reveals and focuses the API key panel from another section with a selected season', async () => {
    await replaceProfileUrl('/profile?season=112#privacy')
    const user = userEvent.setup()
    render(
      <>
        <a
          href={getHrefWithSeason('/profile#api-key', '112')}
          onClick={(e) => e.preventDefault()}
        >
          My API Key
        </a>
        {settings()}
      </>
    )
    expect(
      await screen.findByRole('heading', { name: 'Export data' })
    ).toBeTruthy()
    await user.click(screen.getByRole('link', { name: 'My API Key' }))
    await waitFor(() => expect(document.activeElement?.id).toBe('api-key'))
    expect(screen.getByRole('tabpanel').textContent).toContain('API access')
  })
  it('starts on required linking, and skips unavailable account screens in a local workspace', async () => {
    const { unmount } = render(settings({ required: true }))
    expect(screen.getByRole('tabpanel').textContent).toContain(
      'Connect accounts'
    )
    unmount()
    await replaceProfileUrl('/profile#two-factor', {})
    render(settings({ local: true }))
    expect(screen.queryByRole('tab', { name: /Access/ })).toBeNull()
    expect(screen.getByRole('tabpanel').textContent).toContain('API access')
  })
  it('responds to direct account and API key links on the active page', async () => {
    const user = userEvent.setup()
    await replaceProfileUrl('/profile')
    render(
      <>
        <a href="#two-factor" onClick={(event) => event.preventDefault()}>
          Review sign-in
        </a>
        {settings()}
      </>
    )
    await user.click(screen.getByRole('link', { name: 'Review sign-in' }))
    await waitFor(() =>
      expect(screen.getByRole('tabpanel').textContent).toContain('Two factors')
    )
  })
})

describe('Personal activity', () => {
  it('distinguishes an interrupted read, a retry, a measured zero and a raid submission count', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('', { status: 503 }))
        .mockResolvedValueOnce(
          Response.json({
            seasonsParticipated: 3,
            lordsFelled: 0,
            bestDamage: { damage: 0, bossName: 'Example boss' },
            submissionCount: 625,
            guildWarsParticipated: 4
          })
        )
    )
    render(<LifetimeStats />)
    expect((await screen.findByRole('alert')).textContent).toMatch(/load/i)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/Example boss/i)).toBeTruthy()
    expect(screen.getAllByText('0').length).toBeGreaterThan(0)
    expect(
      screen.getByText('Raid submissions').parentElement?.textContent
    ).toContain('625')
    expect(
      screen.getByText('Guild wars').parentElement?.textContent
    ).not.toContain('625')
  })
  it('shows labeled counts without requiring a chart hover and does not claim delivery', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          mentions: [
            { role: 'Example role A', count: 6 },
            { role: 'Example role B', count: 0 }
          ]
        })
      )
    )
    render(<MentionsReceivedChart />)
    const list = await screen.findByRole('list', { name: 'Role mentions' })
    expect(within(list).getByText('Example role A')).toBeTruthy()
    expect(within(list).getByText('6')).toBeTruthy()
    expect(within(list).getByText('0')).toBeTruthy()
    expect(list.textContent).not.toMatch(/notifications received/i)
  })

  it('distinguishes unavailable history from measured zero and offers team setup only when relevant', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ mentions: [], reason: 'no-history' })
        )
        .mockResolvedValueOnce(
          Response.json({ mentions: [{ role: 'Example team', count: 0 }] })
        )
        .mockResolvedValueOnce(
          Response.json({ mentions: [], reason: 'no-teams' })
        )
    )
    const view = render(<MentionsReceivedChart />)
    expect(
      await screen.findByText(/no role history is available/i)
    ).toBeTruthy()
    expect(screen.queryByText('0')).toBeNull()
    view.rerender(<MentionsReceivedChart key="zero" />)
    expect(await screen.findByText('0')).toBeTruthy()
    view.rerender(<MentionsReceivedChart key="setup" />)
    expect(
      (await screen.findByRole('link', { name: 'Choose teams' })).getAttribute(
        'href'
      )
    ).toBe('#game')
  })
  it('distinguishes a missing player from an empty history', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ linked: false }))
    )
    render(<LifetimeStats />)
    expect(await screen.findByText(/no player is linked/i)).toBeTruthy()
  })
})
