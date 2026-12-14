import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopChrome } from '@/app/components/navigation/DesktopChrome'
import { DesktopSidebar } from '@/app/components/navigation/DesktopSidebar'
import { resolveAccountNavigationState } from '@/app/components/navigation/account-navigation'

const navigation = vi.hoisted(() => ({
  pathname: '/home',
  season: null as string | null
}))

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => ({
    get: (key: string) => (key === 'season' ? navigation.season : null)
  })
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    prefetch: _prefetch,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    children: React.ReactNode
    href: string
    prefetch?: boolean
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  )
}))

vi.mock('@/app/components/SeasonSelector', () => ({
  default: ({ currentSeason }: { currentSeason: string }) => (
    <div data-testid="season-selector" data-season={currentSeason} />
  )
}))

vi.mock('@/app/components/navigation/UserMenu', () => ({
  UserMenu: () => <div data-testid="account-menu" />
}))

const user = { id: 'synthetic-user' }
const profile = {
  user_id: 'synthetic-user',
  role: 'member',
  guild_code: 'DEMO',
  display_name: 'Synthetic Player'
}

function renderChrome(
  props: Partial<React.ComponentProps<typeof DesktopChrome>> = {}
) {
  return render(
    <DesktopChrome
      effectiveRole="member"
      user={user}
      profile={profile}
      hasProfile
      initialLatestSeason="80"
      {...props}
    />
  )
}

function sidebar() {
  return screen.getByRole('navigation', { name: 'Workspaces' })
}

describe('desktop navigation', () => {
  beforeEach(() => {
    navigation.pathname = '/home'
    navigation.season = null
  })

  it('lists the destinations a member may reach, and hides officer-only ones', async () => {
    navigation.pathname = '/player-performance'
    renderChrome()

    // Guild Ops holds the current page, so it is open; members lack Performance.
    const guildOps = within(sidebar())
      .getByRole('button', { name: /Guild Ops/ })
      .getAttribute('aria-controls')
    const list = document.getElementById(guildOps ?? '')
    expect(list).not.toBeNull()
    expect(
      within(list as HTMLElement).queryByRole('link', { name: 'Performance' })
    ).not.toBeInTheDocument()
    expect(
      within(list as HTMLElement).getByRole('link', { name: 'Trends' })
    ).toBeVisible()
  })

  it('finds visible pages across closed groups and keeps the selected season', async () => {
    const keyboard = userEvent.setup()
    navigation.season = '83'
    renderChrome()

    const trigger = screen.getByRole('button', { name: 'Find a page Ctrl K' })
    await keyboard.click(trigger)
    const finder = within(screen.getByRole('dialog', { name: 'Find a page' }))
    const search = finder.getByRole('searchbox')
    expect(search).toHaveFocus()
    expect(finder.queryByRole('link', { name: /Player Lookup/ })).toBeNull()

    await keyboard.type(search, 'war  LINE')
    const lineup = finder.getByRole('link', { name: /Lineups/ })
    expect(lineup).toHaveAttribute('href', '/wars/lineups/offense?season=83')
    expect(finder.queryByRole('link', { name: /Roster/ })).toBeNull()
    await keyboard.keyboard('{ArrowDown}')
    expect(lineup).toHaveFocus()
    await keyboard.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('keeps the profile shortcut intact in the sidebar and page search', async () => {
    const keyboard = userEvent.setup()
    navigation.pathname = '/profile'
    navigation.season = '106'
    renderChrome()
    const destination = '/profile?season=106#api-key'
    expect(
      within(sidebar()).getByRole('link', { name: 'My API Key' })
    ).toHaveAttribute('href', destination)
    await keyboard.click(
      screen.getByRole('button', { name: 'Find a page Ctrl K' })
    )
    const finder = within(screen.getByRole('dialog'))
    await keyboard.type(finder.getByRole('searchbox'), 'my api')
    expect(finder.getByRole('link', { name: /My API Key/ })).toHaveAttribute(
      'href',
      destination
    )
    await keyboard.keyboard('{Escape}')
  })

  it('leads with War Reports for war, ahead of substring matches such as Awards', async () => {
    const keyboard = userEvent.setup()
    renderChrome()
    await keyboard.click(
      screen.getByRole('button', { name: 'Find a page Ctrl K' })
    )
    const finder = within(screen.getByRole('dialog'))
    await keyboard.type(finder.getByRole('searchbox'), 'war')
    expect(finder.getAllByRole('link')[0]).toHaveAccessibleName(
      'War Reports War'
    )
    await keyboard.keyboard('{Escape}')
  })

  it('shows officer destinations to an officer', () => {
    navigation.pathname = '/player-performance'
    renderChrome({ effectiveRole: 'officer' })

    expect(
      within(sidebar()).getByRole('link', { name: 'Performance' })
    ).toHaveAttribute('href', '/player-performance')
  })

  it('marks exactly one destination as the current page', () => {
    navigation.pathname = '/wars/lineups/offense'
    renderChrome()

    const current = within(sidebar())
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual(['Lineups'])
  })

  it('opens the group for the current page and folds the others until toggled', async () => {
    navigation.pathname = '/wars/maps'
    renderChrome()

    const war = screen.getByRole('button', { name: /War/ })
    const raid = screen.getByRole('button', { name: /Raid/ })
    expect(war).toHaveAttribute('aria-expanded', 'true')
    expect(raid).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('link', { name: 'Dashboard' })
    ).not.toBeInTheDocument()

    await userEvent.click(raid)
    expect(raid).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeVisible()
  })

  it('carries the season onto internal links only', async () => {
    navigation.pathname = '/home'
    navigation.season = '83'
    renderChrome()

    expect(screen.getByRole('link', { name: 'Roster' })).toHaveAttribute(
      'href',
      '/roster?season=83'
    )

    await userEvent.click(screen.getByRole('button', { name: /Tools/ }))
    const planner = screen.getByRole('link', { name: /Planner/ })
    expect(planner).toHaveAttribute('href', 'https://tacticusplanner.app/')
    expect(planner).toHaveAttribute('target', '_blank')
    expect(planner).toHaveAttribute('rel', 'noopener noreferrer')
    expect(planner).toHaveTextContent('(opens in new tab)')
  })

  it('names the page in the top strip next to the season and account menu', () => {
    navigation.pathname = '/wars/maps'
    navigation.season = '83'
    renderChrome()

    const strip = screen.getByTestId('desktop-top-strip')
    expect(
      within(strip).getByTestId('desktop-page-identity')
    ).toHaveTextContent('WarMaps')
    expect(within(strip).getByTestId('season-selector')).toHaveAttribute(
      'data-season',
      '83'
    )
    expect(within(strip).getByTestId('account-menu')).toBeInTheDocument()
    expect(strip).toHaveAttribute('data-app-chrome')
  })

  it('limits an inactive session to the safe public destinations and drops the season control', () => {
    navigation.pathname = '/home'
    renderChrome({ hideAnalytics: true, hasProfile: false, profile: null })

    expect(
      within(sidebar()).queryByRole('button', { name: /Raid/ })
    ).not.toBeInTheDocument()
    expect(
      within(sidebar()).queryByRole('button', { name: /Guild Ops/ })
    ).not.toBeInTheDocument()
    expect(within(sidebar()).getByRole('link', { name: 'Home' })).toBeVisible()
    expect(screen.queryByTestId('season-selector')).not.toBeInTheDocument()
  })

  it('renders nothing for a visitor with no session', () => {
    const { container } = renderChrome({ user: null })
    expect(container).toBeEmptyDOMElement()
  })

  it('is desktop-only so the phone shell keeps its own chrome', () => {
    renderChrome()

    expect(screen.getByRole('complementary')).toHaveClass('hidden', 'lg:flex')
    expect(screen.getByTestId('desktop-top-strip')).toHaveClass(
      'hidden',
      'lg:flex'
    )
  })

  it('presents only the workspaces it is given', () => {
    const { visibleWorkspaces } = resolveAccountNavigationState({
      effectiveRole: 'member',
      profile: null
    })
    render(
      <DesktopSidebar
        workspaces={visibleWorkspaces.filter(
          (workspace) => workspace.id === 'command'
        )}
        currentSeason={null}
      />
    )

    expect(
      screen.getAllByRole('button').map((button) => button.textContent)
    ).toEqual(['Command'])
  })
})
