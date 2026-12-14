import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { AdminDashboard } from '@/app/(dashboard)/admin/feature-releases/AdminDashboard'

vi.mock('@/app/(dashboard)/admin/feature-releases/UserManager', () => ({
  UserManager: () => <div>User manager content</div>
}))
vi.mock('@/app/(dashboard)/admin/feature-releases/CarouselManager', () => ({
  CarouselManager: () => (
    <div>
      Carousel content
      <input aria-label="Example announcement" />
    </div>
  )
}))
vi.mock('@/app/(dashboard)/admin/feature-releases/ActivityAnalytics', () => ({
  ActivityAnalytics: () => <div>Analytics content</div>
}))
vi.mock(
  '@/app/(dashboard)/admin/feature-releases/GlobalThresholdsManager',
  () => ({ GlobalThresholdsManager: () => <div>Threshold content</div> })
)

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(location.search)
}))
function open(section = '') {
  history.replaceState(null, '', '/admin/feature-releases?season=112' + section)
  return render(<AdminDashboard />)
}
const tab = (name: string) => screen.getByRole('tab', { name })
afterEach(() => history.replaceState(null, '', '/'))

describe('Admin dashboard sections', () => {
  it('keeps releases, circuit breakers, and invite codes out of the top-level tabs', async () => {
    open()
    const list = screen.getByRole('tablist', { name: 'Administration' })
    expect(
      within(list)
        .getAllByRole('tab')
        .map((button) => button.textContent)
    ).toEqual(['Users', 'Homepage', 'Activity', 'Thresholds'])
    expect(await screen.findByText('User manager content')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Raid overrides' })
    ).toHaveAttribute('href', '/admin/raid-config?season=112')
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute(
      'href',
      '/home?season=112'
    )
    expect(
      screen.queryByRole('link', { name: 'Release information' })
    ).toBeNull()
  })
  it('offers a release report on self-hosted installations only', () => {
    render(<AdminDashboard selfHosted />)
    expect(
      screen.getByRole('link', { name: 'Release information' })
    ).toHaveAttribute('href', '/admin/deployments')
  })
  it('opens Activity directly without opening user search', async () => {
    open('#activity')
    expect(tab('Activity')).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Analytics content')).toBeVisible()
    expect(screen.queryByText('User manager content')).toBeNull()
    expect(
      screen.getByRole('tabpanel', { name: 'Activity' })
    ).toHaveTextContent('Analytics content')
  })
  it('keeps unsaved text in a section and only changes the address on activation', async () => {
    open('#homepage')
    const field = await screen.findByLabelText('Example announcement')
    fireEvent.change(field, { target: { value: 'Draft announcement' } })
    tab('Homepage').focus()
    fireEvent.keyDown(tab('Homepage'), { key: 'ArrowRight' })
    expect(tab('Activity')).toHaveFocus()
    expect(location.hash).toBe('#homepage')
    fireEvent.click(tab('Activity'))
    expect(location.hash).toBe('#activity')
    expect(location.search).toBe('?season=112')
    expect(field).not.toBeVisible()
    act(() => {
      history.replaceState(null, '', '#homepage')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.getByLabelText('Example announcement')).toHaveValue(
      'Draft announcement'
    )
    expect(tab('Homepage')).toHaveAttribute('aria-selected', 'true')
  })
  it('returns to Users for an unknown section', () => {
    open('#unknown')
    expect(tab('Users')).toHaveAttribute('aria-selected', 'true')
  })
})
