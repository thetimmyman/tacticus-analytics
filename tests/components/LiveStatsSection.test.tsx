import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { LiveStatsSection } from '@/app/components/homepage/LiveStatsSection'

it('distinguishes waiting for aggregate figures from a dated snapshot and reported zero', () => {
  const { rerender } = render(<LiveStatsSection initialStats={null} />)
  expect(
    screen.getByRole('region', { name: 'Community totals' })
  ).toHaveAttribute('aria-busy', 'true')
  expect(screen.queryByText('0')).toBeNull()
  const stats = {
    activePlayers: 45,
    battlesTracked: 82,
    guilds: 7,
    totalDamage: 0
  }
  rerender(
    <LiveStatsSection initialStats={{ ...stats, snapshotDate: '2026-03-15' }} />
  )
  expect(screen.getByText(/Snapshot.*March 15, 2026/)).toBeVisible()
  rerender(<LiveStatsSection initialStats={stats} />)
  expect(screen.getByText('0')).toBeVisible()
  expect(screen.queryByText(/Snapshot/)).toBeNull()
})
