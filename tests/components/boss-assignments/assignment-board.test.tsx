/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { QueueViewPanel } from '@/app/(dashboard)/guild-management/upcoming-assignments/components/QueueViewPanel'
import {
  exampleCurrent,
  exampleQueue
} from '../../../.storybook/fixtures/assignments'
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('next/navigation', () => ({
  usePathname: () => '/boss-assignments/current'
}))
vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({ labelFor: (value: string) => value })
}))
const defaults = {
  season: '112',
  data: exampleQueue,
  live: exampleCurrent,
  loading: false,
  error: null,
  isStale: false,
  onRefresh: vi.fn(),
  guildCode: 'EXAMPLE'
}

describe('Assignment board', () => {
  it('changes lineups with the selected stage, including the same stage in a different loop', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<QueueViewPanel {...defaults} />)
    expect(
      screen.getByRole('heading', { name: 'Mortarion' })
    ).toBeInTheDocument()
    const next = screen.getByRole('tab', { name: /M2.*loop 2.*Magnus/i })
    await user.click(next)
    expect(next).toHaveAttribute('aria-selected', 'true')
    expect(
      screen.getByRole('heading', { name: 'Magnus the Red' })
    ).toBeInTheDocument()
    expect(screen.getByText(/1 token short/)).toBeInTheDocument()
    expect(screen.queryByText('Example Atlas')).toBeNull()
    await user.click(screen.getByRole('tab', { name: /M2.*loop 3.*Magnus/i }))
    expect(screen.queryByText(/1 token short/)).toBeNull()
    rerender(
      <QueueViewPanel
        {...defaults}
        data={{ ...exampleQueue, sequence: exampleQueue.sequence?.slice(0, 2) }}
      />
    )
    expect(
      screen.getByRole('heading', { name: 'Mortarion' })
    ).toBeInTheDocument()
  })
  it('shows only usable turns in the ready filter and distinguishes zero from an unknown balance', async () => {
    const user = userEvent.setup()
    render(<QueueViewPanel {...defaults} />)
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Assignment status' }),
      'ready'
    )
    expect(screen.getByText('Example Atlas')).toBeInTheDocument()
    for (const player of [
      'Example Cedar',
      'Example Finch',
      'Example Forge',
      'Example Juniper',
      'Example North'
    ]) {
      expect(screen.queryByText(player)).toBeNull()
    }
    await user.click(screen.getByRole('button', { name: /Example Atlas/ }))
    expect(screen.getByText('489,000')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Example North')).toBeInTheDocument()
  })
  it('retains the player query across stages and offers a way out of empty results', async () => {
    const user = userEvent.setup()
    render(<QueueViewPanel {...defaults} />)
    const input = screen.getByRole('searchbox', {
      name: 'Find player or target'
    })
    await user.type(input, 'atlas')
    expect(screen.getByText('Example Atlas')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /M2.*loop 2.*Magnus/i }))
    expect(input).toHaveValue('atlas')
    expect(screen.getByText(/No matching assignments/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Example Cedar')).toBeInTheDocument()
  })
  it('retains a live row during a failed projection, without treating unavailable attacks as zero', async () => {
    const user = userEvent.setup()
    const refresh = vi.fn()
    render(
      <QueueViewPanel
        {...defaults}
        onRefresh={refresh}
        data={null}
        error="Unavailable"
        attacksMissing
      />
    )
    expect(screen.getByText('Example Atlas')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Example Atlas/ }))
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refresh).toHaveBeenCalledOnce()
  })
})
