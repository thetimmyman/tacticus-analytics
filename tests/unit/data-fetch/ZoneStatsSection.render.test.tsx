import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

const useWarZonesMock = vi.fn()

vi.mock('@/app/(dashboard)/wars/_hooks', () => ({
  useWarZones: (warId: string) => useWarZonesMock(warId)
}))

vi.mock('@/app/(dashboard)/wars/_components/ZoneStatsGrid', () => ({
  default: ({ zones }: { zones: unknown[] }) => (
    <div data-testid="zone-stats-grid">zones:{zones.length}</div>
  )
}))

const { default: ZoneStatsSection } =
  await import('@/app/(dashboard)/wars/[warId]/board/ZoneStatsSection')

afterEach(() => {
  useWarZonesMock.mockReset()
})

describe('ZoneStatsSection', () => {
  it('announces an interrupted read and retries just the zones', () => {
    const refetch = vi.fn()
    useWarZonesMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('unavailable'),
      refetch
    })
    render(<ZoneStatsSection warId="w1" />)
    expect(screen.getByRole('heading', { name: 'Zone results' })).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load zones')
    fireEvent.click(screen.getByRole('button', { name: 'Retry zones' }))
    expect(refetch).toHaveBeenCalledOnce()
    expect(screen.queryByTestId('zone-stats-grid')).toBeNull()
  })

  it('announces loading without rendering empty results or a failed read', () => {
    useWarZonesMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null
    })
    render(<ZoneStatsSection warId="w1" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading zones')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/No zone activity/)).toBeNull()
    expect(screen.queryByTestId('zone-stats-grid')).toBeNull()
  })

  it('presents all recorded zones at a keyboard-accessible jump destination', () => {
    useWarZonesMock.mockReturnValue({
      data: [{ id: 'z1' }, { id: 'z2' }],
      isLoading: false,
      error: null
    })
    render(<ZoneStatsSection warId="w1" />)
    const target = screen.getByRole('region', { name: 'Zone results' })
    expect(target).toHaveAttribute('id', 'war-zone-results')
    expect(target).toHaveAttribute('tabindex', '-1')
    expect(screen.getByTestId('zone-stats-grid')).toHaveTextContent('zones:2')
  })

  it('shows the empty state only after a successful empty read', () => {
    useWarZonesMock.mockReturnValue({ data: [], isLoading: false, error: null })
    render(<ZoneStatsSection warId="w1" />)
    expect(
      screen.getByText('No zone activity has synced for this match.')
    ).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByTestId('zone-stats-grid')).toBeNull()
  })

  it('keeps the previous results visible if a refresh fails', () => {
    useWarZonesMock.mockReturnValue({
      data: [{ id: 'z1' }],
      isLoading: false,
      error: new Error('interrupted'),
      isFetching: true
    })
    render(<ZoneStatsSection warId="w1" />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Showing the last available report.'
    )
    expect(screen.getByRole('button', { name: 'Retry zones' })).toBeDisabled()
    expect(screen.getByTestId('zone-stats-grid')).toHaveTextContent('zones:1')
  })
})
