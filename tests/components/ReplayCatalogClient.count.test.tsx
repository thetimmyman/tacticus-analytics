import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/replays',
  useSearchParams: () => new URLSearchParams()
}))
vi.mock('@/app/lib/catalogs/heroes', () => ({
  useHeroCatalog: () => ({ data: undefined })
}))
vi.mock('@/app/components/ui/HeroUnitPortrait', () => ({
  HeroUnitPortrait: () => null
}))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))

import {
  ReplayCatalogClient,
  ReplayLibrary
} from '@/app/(dashboard)/replays/ReplayCatalogClient'
import type {
  CommunityReplay,
  CommunityReplayFacets,
  CommunityReplayFilters,
  CommunityReplayPage
} from '@/app/lib/replays/community-replay-catalog-shared'

const facets: CommunityReplayFacets = {
  bosses: [],
  difficulties: [],
  seasons: []
}
const filters: CommunityReplayFilters = {}

describe('ReplayCatalogClient count', () => {
  afterEach(() => vi.restoreAllMocks())

  it.each([
    [1234, '1,234 replays'],
    [1, '1 replay']
  ])(
    'formats total %i as %s under a German default locale',
    (total, expected) => {
      const original = Number.prototype.toLocaleString
      vi.spyOn(Number.prototype, 'toLocaleString').mockImplementation(function (
        this: number,
        locales,
        options
      ) {
        return original.call(this, locales ?? 'de-DE', options)
      })
      const result: CommunityReplayPage = {
        replays: [],
        total,
        page: 1,
        pageSize: 48,
        loadFailed: false
      }

      render(
        <ReplayCatalogClient
          result={result}
          facets={facets}
          filters={filters}
          sort="recent"
        />
      )

      expect(screen.getByText(expected)).toBeInTheDocument()
    }
  )
})

const example: CommunityReplay = {
  id: 'example-first',
  title: 'First example',
  bossId: 'Magnus',
  bossName: 'Magnus the Red',
  damage: 55500,
  season: '110',
  raritySet: 'L2',
  difficulty: null,
  encounterRole: 'boss',
  mapId: 'GB_Example_1',
  units: ['Calgar', 'Bellator'],
  isFeatured: false,
  visibility: 'public',
  videoUrl: 'https://www.youtube.com/watch?v=example',
  host: 'youtube',
  sourceDate: '2026-12-03T23:30:00Z',
  dateBasis: 'upload',
  tags: [],
  href: '/boss-playbooks/magnus'
}
const props = {
  result: {
    replays: [
      example,
      {
        ...example,
        id: 'example-second',
        title: 'Second example',
        damage: 50000,
        units: ['Calgar', 'Ragnar']
      }
    ],
    total: 2,
    page: 1,
    pageSize: 48,
    loadFailed: false
  },
  facets: {
    bosses: [{ value: 'Magnus', label: 'Magnus the Red', count: 2 }],
    seasons: [],
    difficulties: [],
    boards: [{ value: 'GB_Example_1', count: 2 }],
    units: [{ value: 'Calgar', count: 2 }]
  },
  query: 'board=GB_Example_1&sort=recent',
  filters: { board: 'GB_Example_1' },
  sort: 'recent' as const,
  canOpenGuide: true
}
const button = (name: string) => screen.getByRole('button', { name })
describe('Replay library interactions', () => {
  it('clears only the requested map and preserves the sort on reset', () => {
    const go = vi.fn()
    render(<ReplayLibrary {...props} navigateAction={go} />)
    fireEvent.click(button('Remove map Example 1'))
    expect(go).toHaveBeenCalledWith('sort=recent')
    fireEvent.click(button('Reset'))
    expect(go).toHaveBeenLastCalledWith('sort=recent')
  })
  it('includes the visible search draft when changing the unit', () => {
    const go = vi.fn()
    render(<ReplayLibrary {...props} navigateAction={go} />)
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'test' }
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Unit' }), {
      target: { value: 'Calgar' }
    })
    const params = new URLSearchParams(go.mock.calls[0]?.[0])
    expect(params.get('unit')).toBe('Calgar')
    expect(params.get('q')).toBe('test')
    expect(params.get('board')).toBe('GB_Example_1')
  })
  it('keeps one selection while paging, compares two attempts and supports removal', () => {
    const { rerender } = render(
      <ReplayLibrary {...props} navigateAction={vi.fn()} />
    )
    fireEvent.click(button('Compare First example'))
    rerender(
      <ReplayLibrary
        {...props}
        result={{ ...props.result, replays: props.result.replays.slice(1) }}
        navigateAction={vi.fn()}
      />
    )
    fireEvent.click(button('Compare Second example'))
    fireEvent.click(button('Compare replays'))
    const dialog = screen.getByRole('dialog', { name: 'Compare replays' })
    expect(dialog).toHaveTextContent('5,500')
    expect(dialog).toHaveTextContent('Bellator')
    expect(dialog).toHaveTextContent('Ragnar')
    expect(dialog).toHaveTextContent('1 shared unit')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove First example' })
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(button('Clear selection'))
    expect(screen.queryByRole('button', { name: 'Clear selection' })).toBeNull()
  })
  it('keeps private guide destinations out of the available actions and offers a first-page recovery', () => {
    const go = vi.fn()
    const { rerender } = render(
      <ReplayLibrary {...props} canOpenGuide={false} navigateAction={go} />
    )
    expect(screen.queryByRole('link', { name: /playbook/i })).toBeNull()
    rerender(
      <ReplayLibrary
        {...props}
        query={props.query + '&page=9'}
        result={{ ...props.result, replays: [], outOfRange: true, page: 9 }}
        navigateAction={go}
      />
    )
    fireEvent.click(button('Go to first page'))
    expect(go).toHaveBeenCalledWith(props.query)
  })
})
