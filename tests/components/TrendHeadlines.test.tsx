/** Headlines are the signed regression slope, never "N/A" (CAGR is undefined for zero-crossing series). */
import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import { HistoricalPerformanceSection } from '@/app/components/playerstats/OverviewTab'
import { TrendDirection } from '@/app/components/guild-trends/TrendChartCard'
import type { GuildTrendsRow } from '@/app/lib/hooks/queries'

vi.mock('@tacticus/ui-kit', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardTitle: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TooltipWrapper: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  )
}))

vi.mock('@tacticus/charting/tooltip', () => ({
  getTooltipStyles: () => ({ contentStyle: {} }),
  DEFAULT_RECHARTS_TOOLTIP_PROPS: { contentStyle: {} },
  asNumericTooltipFormatter: (fn: (v: unknown, n?: unknown) => unknown) => fn
}))

vi.mock('@tacticus/app-core/formatters', () => ({
  formatDamage: vi.fn((v: number) => String(v)),
  formatNumber: vi.fn((v: number) => String(v)),
  formatPercentage: vi.fn((v: number) => `${(v * 100).toFixed(0)}%`),
  formatPercentageDiff: vi.fn((v: number) =>
    v >= 0 ? `+${v.toFixed(0)}%` : `${v.toFixed(0)}%`
  )
}))

vi.mock('@/app/lib/catalogs/rarity-set', () => ({
  getBossLevelFromSetAndRarity: vi.fn(() => 'L4')
}))

// A concrete shape avoids adding to the frozen `unknown` baseline.
type ChartRow = Record<string, string | number | null | undefined>

vi.mock('@/app/components/RechartsWrapper', () => ({
  RadarChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="radar-chart">{children}</div>
  ),
  Radar: () => null,
  PolarGrid: () => null,
  PolarAngleAxis: () => null,
  PolarRadiusAxis: () => null,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  Legend: () => null,
  Tooltip: () => null,
  ReferenceLine: () => null,
  ComposedChart: ({
    children,
    data
  }: {
    children: React.ReactNode
    data?: ChartRow[]
  }) => (
    <div data-testid="composed-chart" data-chart={JSON.stringify(data ?? [])}>
      {children}
    </div>
  ),
  LineChart: ({
    children,
    data
  }: {
    children: React.ReactNode
    data?: ChartRow[]
  }) => (
    <div data-testid="line-chart" data-chart={JSON.stringify(data ?? [])}>
      {children}
    </div>
  ),
  Line: () => null,
  Bar: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null
}))

// Reversed into the prop (newest-first); hand-computed slopes: vsGuild 6.3, vsCluster -2.0, reliability 25.0.
const chronological = [
  {
    season: 'S100',
    vsGuild: -13,
    vsCluster: 10,
    tokens: 10,
    totalDamage: 1_000_000,
    reliability: 0
  },
  {
    season: 'S101',
    vsGuild: -5,
    vsCluster: 8,
    tokens: 20,
    totalDamage: 3_000_000,
    reliability: 25
  },
  {
    season: 'S102',
    vsGuild: 0,
    vsCluster: 6,
    tokens: 0,
    totalDamage: 0,
    reliability: 50
  },
  {
    season: 'S103',
    vsGuild: 8,
    vsCluster: 4,
    tokens: 20,
    totalDamage: 5_000_000,
    reliability: 75
  },
  {
    season: 'S104',
    vsGuild: 12,
    vsCluster: 2,
    tokens: 25,
    totalDamage: 10_000_000,
    reliability: 100
  }
]

const historicalData = {
  seasons: [...chronological].reverse()
}

const renderSection = (hasValidCluster = true) =>
  render(
    <HistoricalPerformanceSection
      data={historicalData}
      hasValidCluster={hasValidCluster}
      selectedSeason="104"
    />
  )

describe('HistoricalPerformanceSection trend headlines', () => {
  it('compares any two recorded seasons, keeping a negative value and exact parity distinct', () => {
    renderSection()
    const table = within(
      screen.getByRole('table', { name: 'Season comparison' })
    )
    const from = table.getByLabelText('From season')
    const to = table.getByLabelText('To season')
    expect(from).toHaveValue('S103')
    expect(to).toHaveValue('S104')
    fireEvent.change(from, { target: { value: 'S100' } })
    fireEvent.change(to, { target: { value: 'S102' } })
    const row = table.getByRole('row', { name: /vs guild/i })
    expect(row).toHaveTextContent('-13.0%')
    expect(row).toHaveTextContent('0.0%')
    expect(row).toHaveTextContent('+13.0 pt')
    expect(table.getByRole('row', { name: /Per token/i })).toHaveTextContent(
      '—'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Swap seasons' }))
    expect(from).toHaveValue('S102')
    expect(to).toHaveValue('S100')
    expect(row).toHaveTextContent('-13.0 pt')
  })

  it('keeps gaps in the plot, skips unavailable comparisons and uses elapsed seasons for the slope', () => {
    const rows = [
      {
        season: 'S104',
        vsGuild: 0,
        vsCluster: null,
        guildRank: 3,
        tokens: 9,
        totalDamage: 82000,
        reliability: null
      },
      {
        season: 'S103',
        vsGuild: null,
        vsCluster: null,
        tokens: 1,
        totalDamage: 70000,
        reliability: null
      },
      {
        season: 'S101',
        vsGuild: -15,
        vsCluster: null,
        guildRank: 7,
        tokens: 4,
        totalDamage: 44000,
        reliability: null
      }
    ]
    render(
      <HistoricalPerformanceSection
        data={{ seasons: rows }}
        hasValidCluster
        selectedSeason="104"
      />
    )
    const table = within(
      screen.getByRole('table', { name: 'Season comparison' })
    )
    expect(table.getByRole('row', { name: /vs guild/i })).toHaveTextContent('—')
    fireEvent.change(table.getByLabelText('From season'), {
      target: { value: 'S101' }
    })
    expect(table.getByRole('row', { name: /Guild rank/i })).toHaveTextContent(
      'Up 4'
    )
    expect(screen.getByText('+5.0 pt')).toBeInTheDocument()
    expect(screen.queryByText('Cluster trend')).not.toBeInTheDocument()
    const values = screen
      .getAllByTestId('composed-chart')
      .flatMap(
        (el) => JSON.parse(el.getAttribute('data-chart') ?? '[]') as ChartRow[]
      )
    expect(values).toContainEqual(
      expect.objectContaining({ season: 'S102', vsGuild: null })
    )
    expect(values).toContainEqual(
      expect.objectContaining({ season: 'S103', vsGuildTrend: -5 })
    )
  })

  it('does not invent a comparison or trend for a single season', () => {
    render(
      <HistoricalPerformanceSection
        data={{ seasons: chronological.slice(0, 1) }}
        hasValidCluster={false}
        selectedSeason="100"
      />
    )
    expect(screen.queryByLabelText('From season')).not.toBeInTheDocument()
    expect(screen.getByText(/one recorded season/i)).toBeInTheDocument()
    expect(screen.queryByText('Guild trend')).not.toBeInTheDocument()
  })

  it('shows the signed per-season slope for a zero-crossing vs-Guild series, never N/A', () => {
    renderSection()
    expect(screen.getByText('Guild trend')).toBeInTheDocument()
    expect(screen.getByText('+6.3 pt')).toBeInTheDocument()
    expect(screen.queryByText('N/A')).not.toBeInTheDocument()
  })

  it('shows a signed negative slope for a declining vs-Cluster series', () => {
    renderSection()
    expect(screen.getByText('Cluster trend')).toBeInTheDocument()
    expect(
      within(
        screen.getByRole('region', { name: 'Against the average' })
      ).getByText('-2.0 pt')
    ).toBeInTheDocument()
  })

  it('shows the cluster trend independently of missing guild benchmarks', () => {
    render(
      <HistoricalPerformanceSection
        data={{
          seasons: historicalData.seasons.map((point) => ({
            ...point,
            vsGuild: null
          }))
        }}
        hasValidCluster
        selectedSeason="104"
      />
    )
    const region = within(
      screen.getByRole('region', { name: 'Against the average' })
    )
    expect(region.queryByText('Guild trend')).not.toBeInTheDocument()
    expect(region.getByText('Cluster trend')).toBeInTheDocument()
    expect(region.getByText('-2.0 pt')).toBeInTheDocument()
  })

  it('hides the cluster headline without a valid cluster', () => {
    renderSection(false)
    expect(screen.queryByText('Cluster trend')).not.toBeInTheDocument()
  })

  it('shows the reliability slope even when a season scored 0 (CAGR-undefined case)', () => {
    renderSection()
    expect(screen.getByText('Trend')).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Reliability' })).getByText(
        '+25.0 pt'
      )
    ).toBeInTheDocument()
  })

  it('plots the consistency panel VERBATIM from totalDamage (already per-token; null when tokens=0)', () => {
    renderSection()
    const charts = screen.getAllByTestId('composed-chart')
    const consistency = charts
      .map((el) => JSON.parse(el.getAttribute('data-chart') ?? '[]'))
      .find(
        (rows: ChartRow[]) =>
          rows.length > 0 && 'avgDamagePerToken' in (rows[0] ?? {})
      ) as Array<{ season: string; avgDamagePerToken: number | null }>
    expect(consistency).toBeDefined()
    // totalDamage is already per-token; a second division must fail here.
    expect(consistency[0]?.avgDamagePerToken).toBe(1_000_000)
    expect(consistency[2]?.avgDamagePerToken).toBeNull() // 0 tokens → null, no fake zero
    expect(consistency[4]?.avgDamagePerToken).toBe(10_000_000)
  })
})

const guildTrendsRow = (
  season: string,
  overrides: Partial<GuildTrendsRow>
): GuildTrendsRow => ({
  season,
  total_damage: 1_000_000,
  total_battles: 100,
  max_hit: 50_000,
  boss_kills: 10,
  active_players: 25,
  guild_member_count: 30,
  participation_rate: 0.8,
  avg_damage_per_token: 10_000,
  vs_cluster_percent: 0,
  guild_rank_in_cluster: 3,
  total_guilds_in_cluster: 10,
  reliability_score: 80,
  ...overrides
})

describe('guild-trends chart headlines', () => {
  it('The guild chart shows the slope for a zero-crossing vs-Cluster series', () => {
    const data = [
      guildTrendsRow('100', { vs_cluster_percent: -5 }),
      guildTrendsRow('101', { vs_cluster_percent: 0 }),
      guildTrendsRow('102', { vs_cluster_percent: 5 })
    ]
    render(<TrendDirection data={data} measure="vs_cluster_percent" />)
    expect(screen.getByText('Trend per season')).toBeInTheDocument()
    expect(screen.getByText('+5.0 pp')).toBeInTheDocument()
    expect(screen.queryByText('N/A')).not.toBeInTheDocument()
  })

  it('The reliability measure shows a signed declining slope', () => {
    const data = [
      guildTrendsRow('100', { reliability_score: 80 }),
      guildTrendsRow('101', { reliability_score: 70 }),
      guildTrendsRow('102', { reliability_score: 60 })
    ]
    render(<TrendDirection data={data} measure="reliability_score" />)
    expect(screen.getByText('Trend per season')).toBeInTheDocument()
    expect(screen.getByText('-10.0')).toBeInTheDocument()
  })
})
