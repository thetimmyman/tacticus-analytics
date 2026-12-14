import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act, within } from '@testing-library/react'
import type { UseQueryResult } from '@tanstack/react-query'
import DashboardSummary from '@/app/components/DashboardSummary'
import * as queryHooks from '@/app/lib/hooks/queries'

// The component only destructures { data, isLoading } from these hooks, so the
// mocks stay minimal instead of faking a full react-query result object.
const queryResult = <T,>(data: T): UseQueryResult<T, Error> =>
  ({ data, isLoading: false }) as unknown as UseQueryResult<T, Error>

vi.mock('@/app/lib/hooks/queries', () => ({
  useTokenUsageByLoop: vi.fn(() => ({ data: [], isLoading: false })),
  useTokenUsageByLoopAndSet: vi.fn(() => ({
    data: { chartData: [], levelKeys: [] },
    isLoading: false
  })),
  useDamageByBossLoop: vi.fn(() => ({ data: [], isLoading: false })),
  useBossPerformanceMetrics: vi.fn(() => ({ data: [], isLoading: false })),
  useGuildVsClusterBoss: vi.fn(() => ({ data: [], isLoading: false })),
  useGuildVsClusterPrime: vi.fn(() => ({ data: [], isLoading: false })),
  useTotalDamage: vi.fn(() => ({
    data: { total_damage: 1000000 },
    isLoading: false
  })),
  useMaxLoop: vi.fn(() => ({ data: { max_loop: 5 }, isLoading: false }))
}))

vi.mock('@/app/hooks/useDebounce', () => ({
  useDebounce: vi.fn((value) => value)
}))

vi.mock('@/app/lib/hooks/usePerformanceOptimized', () => ({
  usePerformanceMonitor: vi.fn(() => ({ start: vi.fn(), end: vi.fn() }))
}))

vi.mock('@/app/components/visualizations/ProgressBar', () => ({
  ProgressBar: ({
    label,
    avgValue,
    maxValue,
    vsClusterPercent
  }: {
    label: string
    avgValue: number
    maxValue: number
    vsClusterPercent?: number
  }) => (
    <div data-testid="progress-bar">
      {label} {avgValue} {maxValue} {vsClusterPercent ?? ''}
    </div>
  ),
  StackedProgressBar: ({ label, total }: { label: string; total: number }) => (
    <div data-testid="stacked-progress-bar">
      {label} total:{total}
    </div>
  )
}))

vi.mock('@/app/components/RechartsWrapper', () => ({
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  PieChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="pie-chart">{children}</div>
  ),
  Pie: () => null,
  Cell: () => null,
  LineChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="line-chart">{children}</div>
  ),
  Line: () => null,
  Legend: () => null,
  BarChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="bar-chart">{children}</div>
  ),
  Bar: () => null,
  LabelList: () => null,
  ComposedChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="composed-chart">{children}</div>
  )
}))

vi.mock('@/app/components/LazyBattleLog', () => ({
  default: () => <div data-testid="lazy-battle-log" />
}))

vi.mock('@/app/components/dashboard/BossPerformanceTrends', () => ({
  BossPerformanceTrends: () => <div data-testid="boss-performance-trends" />
}))

vi.mock('@/app/components/dashboard/SystemHealthWidget', () => ({
  SystemHealthWidget: () => <div data-testid="system-health-widget" />
}))

vi.mock('@/app/components/filters/RarityFilterControls', () => ({
  RarityFilterControls: () => <div data-testid="rarity-filter-controls" />
}))

vi.mock('@/app/components/SeasonSelector', () => ({
  default: () => <div data-testid="season-selector" />
}))

vi.mock('@/app/components/error', () => ({
  DataErrorBoundary: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ChartErrorBoundary: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  )
}))

vi.mock('@tacticus/app-core/formatters', () => ({
  formatNumber: vi.fn((v) => String(v)),
  formatDamage: vi.fn((v) => `${(v / 1000000).toFixed(1)}M`),
  formatPercentage: vi.fn((v) => `${(v * 100).toFixed(0)}%`)
}))

vi.mock('@tacticus/charting/theme', () => ({
  getChartPalette: vi.fn(() => ['#ff0000', '#00ff00', '#0000ff'])
}))

vi.mock('@tacticus/charting', () => ({
  getTooltipStyles: vi.fn(() => ({ contentStyle: {} })),
  DEFAULT_AXIS_STYLES: {},
  DEFAULT_GRID_STYLES: {},
  CHART_MARGINS: { default: { top: 5, right: 30, left: 20, bottom: 5 } }
}))

vi.mock('@tacticus/app-core/rarity-utils', () => ({
  getRarityPrefix: vi.fn((r) => r.charAt(0)),
  normalizeRarity: vi.fn((r) => r),
  Rarity: {}
}))

vi.mock('@tacticus/ui-kit/loading', () => ({
  MechanicusEmptyState: ({
    title,
    description
  }: {
    title: string
    description: string
  }) => (
    <div data-testid="empty-state">
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  )
}))

describe('DashboardSummary', () => {
  const mockedQueries = vi.mocked(queryHooks)

  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
    ) as any

    mockedQueries.useTokenUsageByLoop.mockReturnValue(queryResult({}))
    mockedQueries.useTokenUsageByLoopAndSet.mockReturnValue(queryResult({}))
    mockedQueries.useDamageByBossLoop.mockReturnValue(
      queryResult({ data: [], bosses: [], detailedData: [] })
    )
    mockedQueries.useBossPerformanceMetrics.mockReturnValue(queryResult([]))
    mockedQueries.useGuildVsClusterBoss.mockReturnValue(queryResult([]))
    mockedQueries.useGuildVsClusterPrime.mockReturnValue(queryResult([]))
    mockedQueries.useTotalDamage.mockReturnValue(queryResult(1000000))
    mockedQueries.useMaxLoop.mockReturnValue(queryResult(0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('limits live season forecasts to an active season in the preview environment', () => {
    const forecast = {
      season: {
        number: 81,
        starts_at: '',
        ends_at: '',
        seconds_remaining: 700
      },
      tokens: {
        available_now: 30,
        yet_to_regen: 40,
        capacity: 70,
        cap_bound_players: 0,
        estimated_cap_waste: 0
      },
      bombs: { available_now: 10, yet_to_regen: 20, capacity: 30 },
      per_player: [],
      lap_projection: {
        current_lap: 6,
        tokens_into_current_lap: 10,
        projected_lap_cost: 50,
        projected_finish_lap: 6,
        projected_finish_pct: 0.6,
        basis: 'last_n_laps' as const,
        n: 3,
        confidence: 'medium' as const
      }
    }
    const preview = (isAlpha = true, isLatestSeason = true, seconds = 700) => (
      <DashboardSummary
        selectedGuild="EXAMPLE"
        selectedSeason="81"
        isAlpha={isAlpha}
        isLatestSeason={isLatestSeason}
        initialForecast={{
          ...forecast,
          season: { ...forecast.season, seconds_remaining: seconds }
        }}
      />
    )
    const { rerender } = render(preview())
    expect(screen.getByTestId('season-forecast-strip')).toBeVisible()
    expect(screen.getByTestId('lap-projection-overlay')).toBeVisible()
    for (const state of [
      preview(false),
      preview(true, false),
      preview(true, true, 0)
    ]) {
      rerender(state)
      expect(screen.queryByTestId('season-forecast-strip')).toBeNull()
      expect(screen.queryByTestId('lap-projection-overlay')).toBeNull()
    }
  })

  it('renders with required props', async () => {
    render(
      <DashboardSummary
        selectedGuild="TESTGUILD"
        selectedSeason="81"
        hasCluster={true}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('rarity-filter-controls')).toBeInTheDocument()
    })
  })

  it('marks season damage by scope and keeps an actual zero distinct from missing data', () => {
    mockedQueries.useTotalDamage.mockReturnValue(queryResult(0))
    const { unmount } = render(
      <DashboardSummary selectedGuild="TESTGUILD" selectedSeason="81" />
    )
    const summary = screen.getByRole('region', { name: 'Raid season summary' })
    expect(summary).toHaveTextContent('Season damage')
    expect(summary).toHaveTextContent('All rarities')
    expect(within(summary).getByText('0')).toBeVisible()
    expect(
      screen.getByRole('combobox', { name: 'Jump to report' })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share recap' })).toBeEnabled()
    unmount()
    const retry = vi.fn()
    mockedQueries.useTotalDamage.mockReturnValue({
      ...queryResult(0),
      data: undefined,
      isError: true,
      refetch: retry
    } as unknown as UseQueryResult<number, Error>)
    render(<DashboardSummary selectedGuild="TESTGUILD" selectedSeason="81" />)
    const missing = within(
      screen.getByRole('region', { name: 'Raid season summary' })
    )
    expect(missing.getByText('Unavailable')).toBeInTheDocument()
    missing.getByRole('button', { name: 'Retry season damage' }).click()
    expect(retry).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Lap ledger')).toBeVisible()
  })

  it('labels the final lap in a past season without calling it current', () => {
    mockedQueries.useDamageByBossLoop.mockReturnValue(
      queryResult({
        data: [{ loop: 2, 'Example target': 240 }],
        bosses: ['Example target'],
        detailedData: []
      })
    )
    render(
      <DashboardSummary
        selectedGuild="TESTGUILD"
        selectedSeason="81"
        isLatestSeason={false}
      />
    )
    const summary = screen.getByRole('region', { name: 'Raid season summary' })
    expect(summary).toHaveTextContent('Last lap')
    expect(summary).not.toHaveTextContent('Current lap')
    expect(summary).toHaveTextContent('1 of 1')
  })

  it('renders without cluster support', async () => {
    render(
      <DashboardSummary
        selectedGuild="TESTGUILD"
        selectedSeason="81"
        hasCluster={false}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('rarity-filter-controls')).toBeInTheDocument()
    })
  })

  it('handles empty guild gracefully', async () => {
    render(<DashboardSummary selectedGuild="" selectedSeason="81" />)

    expect(screen.getByText('Loading dashboard data...')).toBeInTheDocument()
  })

  it('displays performance trends component', async () => {
    render(<DashboardSummary selectedGuild="TESTGUILD" selectedSeason="81" />)

    await waitFor(() => {
      expect(screen.getByTestId('boss-performance-trends')).toBeInTheDocument()
    })
  })

  it('offers a targeted retry when the hit report fails', () => {
    vi.useFakeTimers()
    const retry = vi.fn()
    mockedQueries.useBossPerformanceMetrics.mockReturnValue({
      ...queryResult([]),
      data: undefined,
      isError: true,
      refetch: retry
    } as unknown as ReturnType<typeof queryHooks.useBossPerformanceMetrics>)
    render(<DashboardSummary selectedGuild="TESTGUILD" selectedSeason="81" />)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('Target results unavailable')).toBeVisible()
    screen.getByRole('button', { name: 'Retry target results' }).click()
    expect(retry).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('No boss hits')).toBeNull()
  })

  it('shows empty states when charts load without boss data', () => {
    vi.useFakeTimers()

    render(
      <DashboardSummary
        selectedGuild="TESTGUILD"
        selectedSeason="81"
        hasCluster={true}
      />
    )

    act(() => {
      vi.runAllTimers()
    })

    expect(screen.getByText('No boss hits')).toBeInTheDocument()
    expect(screen.getByText('No prime hits')).toBeInTheDocument()
  })

  it('renders progress bars and charts when data is available', () => {
    vi.useFakeTimers()

    mockedQueries.useBossPerformanceMetrics.mockReturnValue(
      queryResult([
        {
          bossName: 'Boss Alpha',
          Name: null,
          tier: 2,
          set: 1,
          rarity: 'Legendary',
          avgDamage: 1000,
          maxDamage: 2000,
          totalDamage: 5000,
          hitCount: 5,
          maxHp: 100,
          encounterId: 0
        },
        {
          bossName: null,
          Name: 'Prime Omega',
          tier: 1,
          set: 0,
          rarity: 'Mythic',
          avgDamage: 500,
          maxDamage: 800,
          totalDamage: 1600,
          hitCount: 2,
          maxHp: 100,
          encounterId: 1
        }
      ])
    )
    mockedQueries.useGuildVsClusterBoss.mockReturnValue(
      queryResult([
        {
          boss_name: 'Boss Alpha',
          set: 1,
          rarity: 'Legendary',
          encounter_type: 'Boss',
          vs_cluster_percent: 0.25,
          guild_avg_damage: null,
          cluster_avg_damage: null
        }
      ])
    )
    mockedQueries.useGuildVsClusterPrime.mockReturnValue(
      queryResult([
        {
          prime_name: 'Prime Omega',
          set: 0,
          rarity: 'Mythic',
          vs_cluster_percent: 0.4,
          guild_avg_damage: null,
          cluster_avg_damage: null
        }
      ])
    )
    mockedQueries.useTokenUsageByLoop.mockReturnValue(
      queryResult({
        0: { bosses: 2, primes: 1, rarities: ['Legendary'], displayLoop: 0 },
        2: { bosses: 1, primes: 0, rarities: [], displayLoop: 2 }
      })
    )
    mockedQueries.useTokenUsageByLoopAndSet.mockReturnValue(
      queryResult({
        0: { total: 3, L1: 1, L2: 2 },
        2: { total: 1, M1: 1 }
      })
    )
    mockedQueries.useDamageByBossLoop.mockReturnValue(
      queryResult({
        data: [
          { loop: 0, 'Boss Alpha': 1000 },
          { loop: 2, 'Boss Alpha': 1200 }
        ],
        bosses: ['Boss Alpha'],
        detailedData: []
      })
    )
    mockedQueries.useMaxLoop.mockReturnValue(queryResult(2))

    render(
      <DashboardSummary
        selectedGuild="TESTGUILD"
        selectedSeason="81"
        hasCluster={true}
      />
    )

    act(() => {
      vi.runAllTimers()
    })

    expect(screen.getAllByTestId('progress-bar')).toHaveLength(2)
    expect(screen.getAllByTestId('stacked-progress-bar')).toHaveLength(2)
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument()
    expect(screen.getByTestId('line-chart')).toBeInTheDocument()
    expect(screen.getByTestId('composed-chart')).toBeInTheDocument()
    expect(screen.getByText('Total: 4')).toBeInTheDocument()
    expect(screen.getByText('1.0M')).toBeInTheDocument()
  })

  it('shows the lap ledger empty state, then an unavailable state on a failed read', () => {
    const { unmount } = render(
      <DashboardSummary selectedGuild="TESTGUILD" selectedSeason="81" />
    )
    expect(screen.getByText('No laps recorded yet')).toBeInTheDocument()
    unmount()

    mockedQueries.useDamageByBossLoop.mockReturnValue({
      data: undefined,
      isLoading: false,
      isPending: false,
      isError: true
    } as unknown as UseQueryResult<never, Error>)
    render(<DashboardSummary selectedGuild="TESTGUILD" selectedSeason="81" />)
    expect(screen.getByText('Lap ledger unavailable')).toBeInTheDocument()
    expect(screen.queryByText('No laps recorded yet')).toBeNull()
  })

  it('lists recorded laps with tokens and marks the newest lap', () => {
    mockedQueries.useDamageByBossLoop.mockReturnValue(
      queryResult({
        data: [
          { loop: 0, 'Boss Alpha': 1000 },
          { loop: 1, 'Boss Alpha': 1200 }
        ],
        bosses: ['Boss Alpha'],
        detailedData: [0, 1].map((loop) => ({
          loop,
          bossName: 'Boss Alpha',
          avgDamage: 1000,
          maxDamage: 2000,
          totalDamage: loop === 0 ? 4000 : 6000,
          hitCount: 4,
          startTime: null,
          endTime: null,
          isPrime: false
        }))
      })
    )
    mockedQueries.useTokenUsageByLoop.mockReturnValue(
      queryResult({
        0: { bosses: 4, primes: 0, rarities: [], displayLoop: 0 }
      })
    )
    render(<DashboardSummary selectedGuild="TESTGUILD" selectedSeason="81" />)
    const ledger = screen.getByTestId('lap-ledger')
    expect(within(ledger).getAllByText('Current').length).toBeGreaterThan(0)
    // Lap 2 has no token record, so it says so instead of showing zero.
    expect(
      within(ledger).getAllByText('Not recorded').length
    ).toBeGreaterThanOrEqual(2)
  })
})
