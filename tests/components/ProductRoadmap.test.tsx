import { render, screen, fireEvent } from '@testing-library/react'
import ProductRoadmapPage from '@/app/(public)/community/roadmap/page'
import { OUTBOUND_KILL_SWITCH_KEY } from '@/supabase/functions/_shared/outbound-kill-switch-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Roadmap } from '@/app/(public)/community/roadmap/Roadmap'
import type { RoadmapItem } from '@/app/(public)/community/roadmap/roadmap-items'

const items: RoadmapItem[] = [
  {
    name: 'Maps',
    summary: 'Plan your next war',
    stage: 'public',
    href: '/wars/maps',
    note: null
  },
  {
    name: 'Tokens',
    summary: null,
    stage: 'public',
    href: null,
    note: 'Officers and leaders'
  },
  {
    name: 'Teams',
    summary: 'Plan your raid',
    stage: 'beta',
    href: '/guild-teams',
    note: 'Officers and leaders'
  },
  { name: 'Summary', summary: null, stage: 'alpha', href: null, note: null },
  {
    name: 'Goals',
    summary: 'Track the season',
    stage: 'coming_soon',
    href: null,
    note: null
  }
]
const filter = (name: string) => screen.getByRole('button', { name })
const search = () => screen.getByRole('searchbox', { name: 'Search roadmap' })
const rows = () => screen.queryAllByRole('article')
describe('Product roadmap', () => {
  it('orders by release stage, names each link and keeps restricted rows visible', () => {
    render(<Roadmap items={items} />)
    expect(rows()).toHaveLength(5)
    expect(rows()[0]?.textContent).toContain('Maps')
    expect(
      screen.getByRole('link', { name: 'Open Maps' }).getAttribute('href')
    ).toBe('/wars/maps')
    expect(
      screen.getByRole('link', { name: 'Open Teams' }).getAttribute('href')
    ).toBe('/guild-teams')
    expect(screen.queryByRole('link', { name: 'Open Tokens' })).toBeNull()
    expect(screen.getAllByText('Officers and leaders')).toHaveLength(2)
  })
  it('matches all query words across names and descriptions and updates stage counts', () => {
    render(<Roadmap items={items} />)
    fireEvent.change(search(), { target: { value: '  PlaN ' } })
    expect(rows()).toHaveLength(2)
    expect(filter('All 2').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(filter('Public 1'))
    expect(rows()).toHaveLength(1)
    fireEvent.change(search(), { target: { value: ' raid team ' } })
    expect(rows()).toHaveLength(0)
    expect(
      screen.getByRole('heading', { name: 'No matching features' })
    ).toBeTruthy()
    fireEvent.click(filter('Beta 1'))
    expect(rows()).toHaveLength(1)
    expect(rows()[0]?.textContent).toContain('Teams')
    fireEvent.click(filter('Reset'))
    expect(rows()).toHaveLength(5)
    expect(document.activeElement).toBe(search())
  })
  it('distinguishes no publications from a failed read and offers the right way back', () => {
    const { rerender } = render(<Roadmap items={[]} />)
    expect(screen.getByText('No features listed yet')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    rerender(<Roadmap items={null} />)
    expect(screen.getByRole('alert').textContent).toContain(
      'Could not load the roadmap'
    )
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Support' })).toBeTruthy()
  })
})

const filters = vi.hoisted(() => ({
  auth: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  neq: vi.fn(),
  order: vi.fn()
}))
vi.mock('@/app/components/NavigationServer', () => ({
  NavigationServer: () => null
}))
vi.mock('@/app/lib/auth', () => ({ getAuthUser: filters.auth }))
vi.mock('@/app/lib/db', () => ({ serviceDb: () => ({ from: filters.from }) }))
describe('Release list on the public page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    filters.from.mockReturnValue({ select: filters.select })
    filters.select.mockReturnValue({ neq: filters.neq })
    filters.neq.mockReturnValue({ order: filters.order })
    filters.order.mockResolvedValue({
      data: [
        {
          display_name: 'Planner',
          description: null,
          release_stage: 'public',
          route: '/boss-assignments/season'
        }
      ],
      error: null
    })
  })
  it.each(['Officer', 'officer', 'Leader', 'leader'])(
    'retains the link for a current %s and excludes operational settings',
    async (role) => {
      filters.auth.mockResolvedValue({
        profile: { role },
        user: { membershipStatus: 'active' }
      })
      render(await ProductRoadmapPage())
      expect(filters.from).toHaveBeenCalledWith('feature_releases')
      expect(filters.select).toHaveBeenCalledWith(
        'display_name, description, release_stage, route'
      )
      expect(filters.neq).toHaveBeenCalledWith(
        'feature_key',
        OUTBOUND_KILL_SWITCH_KEY
      )
      expect(filters.order).toHaveBeenCalledWith('sort_order', {
        ascending: true
      })
      expect(
        screen.getByRole('link', { name: 'Open Planner' }).getAttribute('href')
      ).toBe('/boss-assignments/season')
    }
  )
  it('avoids using an inactive officer role', async () => {
    filters.auth.mockResolvedValue({
      profile: { role: 'officer' },
      user: { membershipStatus: 'inactive' }
    })
    render(await ProductRoadmapPage())
    expect(screen.queryByRole('link', { name: 'Open Planner' })).toBeNull()
    expect(screen.getByText('Active membership required')).toBeTruthy()
  })
  it('still renders guest navigation on a failed read', async () => {
    filters.auth.mockRejectedValue(new Error('Unavailable'))
    filters.order.mockResolvedValue({
      data: null,
      error: new Error('Unavailable')
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      render(await ProductRoadmapPage())
      expect(screen.getByRole('link', { name: 'Get started' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    } finally {
      log.mockRestore()
    }
  })
})
