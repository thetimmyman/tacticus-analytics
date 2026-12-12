import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { PlayerTokens } from '@/app/components/token-usage/types'
import SummaryStats from '@/app/components/token-usage/SummaryStats'

vi.mock('@tacticus/app-core/formatters', () => ({
  formatNumber: (value: number, decimals?: number) => {
    if (typeof decimals === 'number') {
      return Number(value).toFixed(decimals)
    }
    return String(value)
  }
}))

const makePlayer = (overrides: Partial<PlayerTokens>): PlayerTokens => ({
  userId: 'u1',
  displayName: 'Alpha',
  totalTokens: 0,
  bossTokens: 0,
  primeTokens: 0,
  avgTokensPerLoop: 0,
  efficiency: 0,
  tokensByRarity: {
    common: 0,
    uncommon: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
    mythic: 0
  },
  ...overrides
})

describe('SummaryStats', () => {
  it('renders stats, data sources, and average regen', () => {
    const players = [
      makePlayer({
        userId: 'u1',
        dataSource: 'live',
        tokensAvailable: 2,
        burnedTokensUsage: 4,
        bombsAvailable: 1,
        tokenNextSeconds: 3600
      }),
      makePlayer({
        userId: 'u2',
        dataSource: 'calculated',
        tokensAvailable: 1,
        bombsAvailable: 1,
        tokenNextSeconds: 1800
      }),
      makePlayer({
        userId: 'u3',
        dataSource: 'default',
        tokensAvailable: 3,
        bombsAvailable: 0
      }),
      makePlayer({ userId: 'u4', tokensAvailable: 0 })
    ]

    render(
      <SummaryStats
        totalStats={{
          totalTokens: 42,
          maxTokens: 7,
          averageUsage: 3.5,
          tokensAvailableAvg: 1.5,
          bombsAvailableCount: 2
        }}
        totalTokensAvailable={6}
        totalBurned={4}
        players={players}
        showBurned
      />
    )

    expect(screen.getByRole('heading', { name: 'Tokens ready' })).toBeVisible()
    expect(screen.getByText('6')).toBeVisible()
    expect(screen.getByText('1 at cap · 3 below cap')).toBeVisible()
    expect(screen.getByText('1 Live')).toBeInTheDocument()
    expect(screen.getByText('1 Estimated')).toBeInTheDocument()
    expect(screen.getByText('2 Default')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Details'))
    for (const [metric, value] of Object.entries({
      Used: '42',
      'Most used': '7',
      'Avg. used': '3.5',
      'Avg. ready': '1.5',
      'Avg. refill': '45m',
      'With bombs': '2 of 3',
      'Behind pace': '4',
      Overcapped: '—'
    })) {
      expect(screen.getByText(metric).nextElementSibling).toHaveTextContent(
        value
      )
    }
    expect(screen.queryByText('5-Season Veterans')).toBeNull()
  })

  it('marks average refill as unavailable when everyone is capped', () => {
    const players = [
      makePlayer({
        userId: 'u1',
        dataSource: 'live',
        tokensAvailable: 3,
        tokenNextSeconds: 3600
      }),
      makePlayer({
        userId: 'u2',
        dataSource: 'calculated',
        tokensAvailable: 3,
        tokenNextSeconds: null
      })
    ]

    render(
      <SummaryStats
        totalStats={{
          totalTokens: 10,
          maxTokens: 5,
          averageUsage: 2.5,
          tokensAvailableAvg: 3,
          bombsAvailableCount: 0
        }}
        totalTokensAvailable={6}
        totalBurned={0}
        players={players}
      />
    )

    fireEvent.click(screen.getByText('Details'))
    expect(
      screen.getByText('Avg. refill').nextElementSibling
    ).toHaveTextContent('—')
    expect(screen.getByText('With bombs').nextElementSibling).toHaveTextContent(
      '—'
    )
  })
})
