/** @vitest-environment happy-dom */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import PerformanceLeaderboardClient from '@/app/(dashboard)/boss-assignments/performance/PerformanceLeaderboardClient'
import type { TokenPerformanceEntry } from '@/app/lib/boss-assignments/token-performance-types'
import { PlayerLinkScope } from '@/app/components/ui/PlayerLink'
const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  usePathname: () => '/boss-assignments/performance',
  useRouter: () => ({ refresh })
}))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({
    labelFor: (value: string) =>
      value === 'Example B' ? 'Example B (North)' : value
  })
}))

function entry(
  displayName: string,
  score: number | null,
  tokensSpent = 1
): TokenPerformanceEntry {
  return {
    displayName,
    score,
    tokensSpent,
    tier: score == null ? 'insufficient' : 'officer_target',
    expectedTokens: score == null ? null : 20,
    actualDamage: Math.round((score ?? 0.8) * tokensSpent * 1000),
    expectedDamage: score == null ? null : 1000 * tokensSpent
  }
}
const props = {
  guildCode: 'EXAMPLE',
  latestSeason: '112',
  selectedSeason: '111',
  tokenPerformance: {
    one: { Magnus_M2: entry('Example A', null, 3) },
    two: { Magnus_M2: entry('Example B', 0, 4) },
    three: {
      Magnus_M2: {
        ...entry('Example C', 1.25, 3),
        perLoop: {
          2: { loopIndex: 2, tokensSpent: 3, score: 1.25, actualDamage: 3750 }
        }
      },
      Mortarion_M1: entry('Example C', 0.25),
      Riptide_L1: entry('Example C', null, 8)
    },
    four: { Magnus_M2: entry('Example D', 1) },
    five: { Magnus_M2: entry('Example E', null, 0) }
  }
}

const results = () => within(screen.getByRole('table'))
const names = () =>
  results()
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent?.match(/Example [A-Z]/)?.[0])
const detail = async (name: string) => {
  const user = userEvent.setup()
  const trigger = results().getByRole('button', { name: new RegExp(name) })
  await user.click(trigger)
  return { trigger, user, dialog: within(await screen.findByRole('dialog')) }
}
describe('Assignment results', () => {
  it('keeps missing results last in either direction and shows zero separately from no score', async () => {
    const user = userEvent.setup()
    render(<PerformanceLeaderboardClient {...props} />)
    expect(names()).toEqual([
      'Example C',
      'Example D',
      'Example B',
      'Example A',
      'Example E'
    ])
    expect(results().getByText('0.00')).toBeInTheDocument()
    expect(results().getAllByText('Unscored')).toHaveLength(2)
    await user.click(
      results().getByRole('button', { name: 'Sort Score ascending' })
    )
    expect(names()).toEqual([
      'Example B',
      'Example C',
      'Example D',
      'Example A',
      'Example E'
    ])
    await user.click(results().getByRole('button', { name: 'Sort by Player' }))
    expect(names()).toEqual([
      'Example A',
      'Example B',
      'Example C',
      'Example D',
      'Example E'
    ])
    await user.click(results().getByRole('button', { name: 'Sort by Tokens' }))
    expect(names()).toEqual([
      'Example C',
      'Example B',
      'Example A',
      'Example D',
      'Example E'
    ])
  })
  it('uses friendly names for search without recalculating the guild totals', async () => {
    const user = userEvent.setup()
    render(<PerformanceLeaderboardClient {...props} />)
    const search = screen.getByRole('searchbox')
    await user.type(search, 'north')
    expect(names()).toEqual(['Example B'])
    expect(screen.getByText('3 of 5')).toBeInTheDocument()
    await user.type(search, 'xyz')
    expect(screen.getByText('No matching players')).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Clear search and filters' })
    )
    expect(search).toHaveFocus()
    expect(names()).toHaveLength(5)
  })
  it('explains the token-weighted calculation, excludes unscored tokens and keeps original loop numbers', async () => {
    render(<PerformanceLeaderboardClient {...props} />)
    const { trigger, user, dialog } = await detail('Example C')
    expect(dialog.getByText(/4 of 12 tokens/)).toBeInTheDocument()
    expect(dialog.getByText(/Loop 3/)).toBeInTheDocument()
    expect(dialog.getByText('No reliable target')).toBeInTheDocument()
    expect(dialog.getAllByText(/20 guild tokens/)).toHaveLength(2)
    expect(
      dialog.getByRole('link', { name: /Player report/ }).getAttribute('href')
    ).toContain('season=111')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger).toHaveFocus()
  })
  it('filters from the score breakdown, including a measured zero and shared ranks', async () => {
    const user = userEvent.setup()
    render(<PerformanceLeaderboardClient {...props} />)
    const range = within(screen.getByRole('group', { name: 'Filter by score' }))
    await user.click(range.getByRole('button', { name: /Met target.*2/ }))
    expect(names()).toEqual(['Example C', 'Example D'])
    expect(results().getAllByText('#1')).toHaveLength(2)
    await user.click(range.getByRole('button', { name: /Below.*1/ }))
    expect(names()).toEqual(['Example B'])
    await user.click(range.getByRole('button', { name: /Below.*1/ }))
    expect(names()).toHaveLength(5)
    await user.click(range.getByRole('button', { name: /Unscored.*2/ }))
    expect(names()).toEqual(['Example A', 'Example E'])
  })
  it('shows members the explanation for an empty score without a restricted link', async () => {
    render(
      <PlayerLinkScope role="member">
        <PerformanceLeaderboardClient {...props} />
      </PlayerLinkScope>
    )
    const { dialog } = await detail('Example E')
    expect(dialog.getByText(/No tokens spent/)).toBeInTheDocument()
    expect(dialog.queryByRole('link')).toBeNull()
  })
  it('distinguishes a failed read from a season without records', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <PerformanceLeaderboardClient {...props} tokenPerformance={{}} />
    )
    expect(screen.getByText('No results for season 111')).toBeInTheDocument()
    rerender(
      <PerformanceLeaderboardClient {...props} tokenPerformance={null} />
    )
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refresh).toHaveBeenCalledOnce()
    expect(screen.queryByText('No results for season 111')).toBeNull()
  })
})
