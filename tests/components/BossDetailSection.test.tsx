import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BossDetailSection } from '@/app/components/playerstats/BossDetailSection'
import { VS_GUILD_NA } from '@/app/components/playerstats/hooks/useGuildComparisonOverlay'
import type { BossStatDetail } from '@/app/components/playerstats/types'

// Boss vs prime entries at the two BossPerformanceTable call sites: a swap type-checks.

vi.mock('@/app/lib/catalogs/rarity-set', () => ({
  getBossLevelFromSetAndRarity: vi.fn(() => 'L4')
}))

const statDetail = (
  overrides: Partial<BossStatDetail> = {}
): BossStatDetail => ({
  damage: 5000000,
  tokens: 10,
  avgDamage: 500000,
  biggestHit: 900000,
  vsClusterAvg: 5,
  vsGuildAvg: 10,
  crashes: 1,
  sweeps: 2,
  oneShots: 3,
  totalTokens: 10,
  totalDamageWithSweeps: 5000000,
  avgDamageWithSweeps: 500000,
  set: 0,
  rarity: 'Legendary',
  ...overrides
})

describe('BossDetailSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const renderSection = (boss = statDetail(), prime = statDetail()) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    })
    return render(
      <QueryClientProvider client={queryClient}>
        <BossDetailSection
          bossStats={{ AlphaBoss_L: boss }}
          primeStats={{ ExampleSupport_L: prime }}
          hasValidCluster={true}
          playerName="TestPlayer"
        />
      </QueryClientProvider>
    )
  }

  const sectionFor = (title: string) => {
    const heading = screen.getByRole('heading', { name: title })
    const section = heading.parentElement
    if (!section) throw new Error(`No section container for "${title}"`)
    return section
  }

  it('plots unclipped differences around zero and leaves a gap for missing averages', () => {
    renderSection(
      statDetail({ vsGuildAvg: 80, vsClusterAvg: -15 }),
      statDetail({ vsGuildAvg: VS_GUILD_NA, vsClusterAvg: 125 })
    )
    const comparison = screen.getByRole('region', {
      name: 'Performance by target'
    })
    const [boss, prime] = within(comparison).getAllByRole('listitem')
    expect(boss).toHaveTextContent('+80%')
    expect(boss).toHaveTextContent('-15%')
    expect(prime).toHaveTextContent('No comparison')
    expect(prime).toHaveTextContent('+125%')
    // Both series share the full signed scale. Missing values have no bar.
    const bars = comparison.querySelectorAll<HTMLElement>('[style*="width"]')
    expect(
      Array.from(bars, (bar) => [bar.style.left, bar.style.width])
    ).toEqual([
      ['50%', '32%'],
      ['44%', '6%'],
      ['50%', '50%']
    ])
  })

  it('renders boss entries under Boss Performance and prime entries under Prime Performance', () => {
    renderSection()

    const bossSection = sectionFor('Boss Performance')
    expect(
      within(bossSection).getAllByText('Alpha Boss').length
    ).toBeGreaterThan(0)
    expect(within(bossSection).queryAllByText('Example Support')).toHaveLength(
      0
    )

    const primeSection = sectionFor('Prime Performance')
    expect(
      within(primeSection).getAllByText('Example Support').length
    ).toBeGreaterThan(0)
    expect(within(primeSection).queryAllByText('Alpha Boss')).toHaveLength(0)
  })

  it('expands a boss row on click', () => {
    renderSection()

    const bossSection = sectionFor('Boss Performance')
    expect(
      within(bossSection).queryByText('No loop details available for this boss')
    ).not.toBeInTheDocument()

    const row = within(bossSection)
      .getAllByText('Alpha Boss')
      .map((el) => el.closest('tr'))
      .find((tr) => tr !== null)
    expect(row).toBeTruthy()
    fireEvent.click(row!)

    expect(
      within(bossSection).getByText('No loop details available for this boss')
    ).toBeInTheDocument()
  })
})
