import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PlayerLink, PlayerLinkScope } from '@/app/components/ui/PlayerLink'

const mockUsePathname = vi.fn()

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
    title
  }: {
    children: React.ReactNode
    href: string
    className?: string
    title?: string
  }) => (
    <a href={href} className={className} title={title}>
      {children}
    </a>
  )
}))

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname()
}))

describe('PlayerLink', () => {
  beforeEach(() => {
    mockUsePathname.mockReset()
  })

  it('shows names without inactive lookup destinations for members', () => {
    mockUsePathname.mockReturnValue('/leaderboards')
    render(
      <PlayerLinkScope role="member">
        <PlayerLink playerName="Another member" />
      </PlayerLinkScope>
    )
    expect(screen.getByText('Another member')).toBeVisible()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('leaves out a report action when lookup is unavailable', () => {
    mockUsePathname.mockReturnValue('/guild-teams')
    render(
      <PlayerLinkScope role="member">
        <PlayerLink playerName="Example Atlas" hideWhenUnavailable>
          Player report
        </PlayerLink>
      </PlayerLinkScope>
    )
    expect(screen.queryByText('Player report')).toBeNull()
  })

  it.each(['leader', 'officer'])(
    'keeps the player, guild and season together for %s lookup',
    (role) => {
      mockUsePathname.mockReturnValue('/leaderboards')
      render(
        <PlayerLinkScope role={role}>
          <PlayerLink
            playerName="Another member"
            guild="EXAMPLE"
            season="112"
          />
        </PlayerLinkScope>
      )
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        '/player-stats?search=Another%20member&season=112&guild=EXAMPLE'
      )
    }
  )

  it('preserves the report season when following a standings link', () => {
    mockUsePathname.mockReturnValue('/leaderboards')
    render(<PlayerLink playerName="Example A & B" season="112" />)
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/player-stats?search=Example%20A%20%26%20B&season=112'
    )
  })

  it('renders a span when already on player stats', () => {
    mockUsePathname.mockReturnValue('/player-stats')

    render(<PlayerLink playerName="Alpha" />)

    expect(screen.getByText('Alpha')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('renders a link to player stats search', () => {
    mockUsePathname.mockReturnValue('/dashboard')

    render(
      <PlayerLink playerName="Hive Tyrant" className="extra">
        Custom Label
      </PlayerLink>
    )

    const link = screen.getByRole('link', { name: 'Custom Label' })
    expect(link).toHaveAttribute('href', '/player-stats?search=Hive%20Tyrant')
    expect(link).toHaveAttribute('title', 'View stats for Hive Tyrant')
    expect(link).toHaveClass('extra')
  })
})
