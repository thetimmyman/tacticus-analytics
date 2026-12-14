import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildReadinessFigures,
  type ReadinessInput
} from '@/app/lib/briefing/readiness-figures'
import ReadinessStrip from '@/app/components/briefing/ReadinessStrip'

vi.mock('@/app/components/navigation/ChromeLink', () => ({
  ChromeLink: ({
    href,
    children,
    ...rest
  }: {
    href: string
    children: ReactNode
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  )
}))

const BASE: ReadinessInput = {
  liveGuildRaid: null,
  liveBombs: null,
  hasPlayerApiKey: false,
  summaryLoaded: true,
  boss: { displayName: 'Example Boss', hpPercentage: 42.4, loop: 3 },
  guildRank: 12,
  playerRank: 4
}

const byId = (input: ReadinessInput, id: string) =>
  buildReadinessFigures(input).find((f) => f.id === id)!

afterEach(cleanup)

describe('buildReadinessFigures', () => {
  it('prefers the live token status over the snapshot', () => {
    const f = byId(
      {
        ...BASE,
        liveGuildRaid: { current: 2, max: 3, nextInSeconds: 3600 },
        snapshotGuildRaid: { current: 1, max: 3, nextInSeconds: null }
      },
      'raid-tokens'
    )
    expect(f).toMatchObject({
      state: 'ready',
      value: '2 / 3',
      detail: 'next in 1h 0m'
    })
  })

  it('shows loading while a key-backed live read is pending, then unavailable', () => {
    const pending = { ...BASE, hasPlayerApiKey: true }
    expect(byId(pending, 'raid-tokens').state).toBe('loading')
    expect(byId(pending, 'bombs').state).toBe('loading')
    expect(
      byId({ ...pending, liveTokensTimedOut: true }, 'raid-tokens').state
    ).toBe('unavailable')
  })

  it('reports not recorded, never zero, without a key or a value', () => {
    const f = byId(BASE, 'raid-tokens')
    expect(f.state).toBe('not-recorded')
    expect(f.value).toBeUndefined()
    expect(byId({ ...BASE, guildRank: null }, 'guild-rank').state).toBe(
      'not-recorded'
    )
    expect(byId({ ...BASE, guildRank: 0 }, 'guild-rank').state).toBe(
      'not-recorded'
    )
  })

  it('marks summary-backed figures unavailable when the summary did not load', () => {
    const input = { ...BASE, summaryLoaded: false, boss: undefined }
    expect(byId(input, 'boss').state).toBe('unavailable')
    expect(byId(input, 'your-rank').state).toBe('unavailable')
  })

  it.each([
    [0, '0%'],
    [0.05, '<1%'],
    [0.85, '<1%'],
    [1, '1%'],
    [99, '99%'],
    [99.96, '>99%'],
    [100, '100%']
  ] as const)(
    'reports %s percent boss health without rounding away a live edge',
    (hpPercentage, expected) => {
      expect(
        byId(
          {
            ...BASE,
            boss: { displayName: 'Example Boss', hpPercentage, loop: 2 }
          },
          'boss'
        ).value
      ).toBe(expected)
    }
  )

  it('formats boss, lap and ranks', () => {
    expect(byId(BASE, 'boss')).toMatchObject({
      value: '42%',
      detail: 'Example Boss · lap 3'
    })
    expect(byId(BASE, 'your-rank').value).toBe('#4')
  })

  it('does not report a finished live read as loading for a missing bomb count', () => {
    const f = byId(
      {
        ...BASE,
        hasPlayerApiKey: true,
        liveGuildRaid: { current: 3, max: 3, nextInSeconds: null }
      },
      'bombs'
    )
    expect(f.state).toBe('not-recorded')
  })
})

describe('ReadinessStrip', () => {
  it('links each figure to its detail page with the season', () => {
    render(
      <ReadinessStrip
        figures={buildReadinessFigures({
          ...BASE,
          snapshotGuildRaid: { current: 3, max: 3, nextInSeconds: null }
        })}
        season="42"
      />
    )
    const strip = screen.getByRole('region', { name: 'Where you stand now' })
    const links = within(strip).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/dashboard?season=42',
      '/dashboard?season=42',
      '/boss?season=42',
      '/leaderboards?season=42',
      '/player-stats?season=42'
    ])
    expect(within(strip).getByText('3 / 3')).toBeTruthy()
  })

  it('renders distinct loading and unavailable states', () => {
    render(
      <ReadinessStrip
        figures={buildReadinessFigures({
          ...BASE,
          hasPlayerApiKey: true,
          summaryLoaded: false,
          boss: undefined
        })}
        season={null}
      />
    )
    expect(screen.getAllByText('Loading').length).toBe(2)
    expect(screen.getAllByText('Unavailable').length).toBe(3)
    expect(screen.queryByText('0')).toBeNull()
  })
})
