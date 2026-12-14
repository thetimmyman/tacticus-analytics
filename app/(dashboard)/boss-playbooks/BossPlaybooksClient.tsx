'use client'

import { useState, useMemo, useId, useRef } from 'react'
import { ExternalLink, Search } from 'lucide-react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { BossCard } from './components/BossCard'
import { SeasonalBossHub } from './components/SeasonalBossHub'
import type { SeasonalBossHubData } from './seasonal-hub-utils'
import type { PlaybooksData, SeasonConfigInfo } from './types'
import {
  buildSeasonCanonicalMap,
  filterBosses,
  sortBossesByName
} from './utils/playbook-helpers'

interface BossPlaybooksClientProps {
  initialView?: 'season' | 'library'
  currentSeasonIndex: number
  allSeasons: SeasonConfigInfo[]
  playbooks: PlaybooksData
  seasonalHub: SeasonalBossHubData | null
}

export function BossPlaybooksClient({
  seasonalHub,
  ...library
}: BossPlaybooksClientProps) {
  if (!seasonalHub)
    return <PlaybookLibrary {...library} separateWindow={false} />
  const {
    guildCode,
    canManageHerald,
    canManageTargets,
    opsLoadFailed,
    seasonNumber
  } = seasonalHub
  return (
    <PlaybooksWorkspace
      key={JSON.stringify([
        library.initialView,
        guildCode,
        canManageHerald,
        canManageTargets,
        opsLoadFailed,
        seasonNumber
      ])}
      data={seasonalHub}
      {...library}
    />
  )
}

type LibraryProps = Omit<BossPlaybooksClientProps, 'seasonalHub'>

function PlaybooksWorkspace({
  data,
  initialView,
  ...library
}: LibraryProps & { data: SeasonalBossHubData }) {
  const id = useId()
  const [view, setView] = useState<'season' | 'library'>(
    initialView ?? 'season'
  )
  const [dirty, setDirty] = useState(false)
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <SeasonalBossHub
        data={data}
        active={view === 'season'}
        onDirtyChange={setDirty}
        id={id}
        tabs={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SegmentedToggle<'season' | 'library'>
              semantics="tab"
              idPrefix={id}
              label="Playbook view"
              className="w-full sm:w-auto [&>button]:min-h-11 [&>button]:px-4 [&>button]:text-sm"
              value={view}
              onChange={setView}
              options={[
                {
                  label: 'Season',
                  value: 'season',
                  controls: id + '-season-view'
                },
                {
                  label: 'All playbooks',
                  value: 'library',
                  controls: id + '-library-view'
                }
              ]}
            />
            {dirty && (
              <span
                role="status"
                className="flex items-center gap-1.5 text-xs font-semibold text-primary-wh40k"
              >
                <span className="size-2 rounded-full bg-(--warning)" />
                Unsaved season edits
              </span>
            )}
          </div>
        }
      />
      <div
        role="tabpanel"
        id={id + '-library-view'}
        aria-labelledby={id + '-library'}
        hidden={view !== 'library'}
      >
        <PlaybookLibrary {...library} separateWindow={dirty} />
      </div>
    </div>
  )
}

function PlaybookLibrary({
  currentSeasonIndex,
  allSeasons,
  playbooks,
  separateWindow
}: LibraryProps & { separateWindow: boolean }) {
  const search = useRef<HTMLInputElement>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSeason, setSelectedSeason] = useState<string>('all')

  const data = playbooks

  const seasonCanonicalMap = useMemo(
    () => buildSeasonCanonicalMap(allSeasons),
    [allSeasons]
  )

  const filteredBosses = useMemo(() => {
    const result = filterBosses({
      bosses: data.bosses,
      seasonCanonicalMap,
      selectedSeason,
      searchQuery
    })
    return sortBossesByName(result)
  }, [data.bosses, seasonCanonicalMap, searchQuery, selectedSeason])

  const hasFilters = !!searchQuery || selectedSeason !== 'all'
  const reset = () => {
    setSearchQuery('')
    setSelectedSeason('all')
    search.current?.focus()
  }
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <FilterBar
        inlineSearch
        search={
          <label className="relative min-w-0 flex-[1_1_17rem]">
            <span className="sr-only">Search playbooks</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              ref={search}
              type="search"
              placeholder="Boss, faction or strain"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-(--card-border) bg-(--bg-secondary) pr-3 pl-10 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm"
            />
          </label>
        }
        primaryFilters={
          allSeasons.length > 0 && (
            <select
              aria-label="Season configuration"
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="min-h-11 min-w-0 max-w-full flex-auto rounded-lg border border-(--card-border) bg-(--bg-secondary) pl-3 text-sm text-primary-wh40k sm:flex-initial"
            >
              <option value="all">All configurations</option>
              {allSeasons.map((season) => (
                <option key={season.id} value={season.id}>
                  Config {season.index}
                  {season.index === currentSeasonIndex + 1 ? ' · Current' : ''}
                </option>
              ))}
            </select>
          )
        }
        activeCount={Number(hasFilters)}
        onReset={reset}
        resultCount={
          <>
            <b className="tabular-nums text-primary-wh40k">
              {filteredBosses.length}
            </b>{' '}
            of {data.bosses.length} playbooks
          </>
        }
      />
      {separateWindow && (
        <p className="flex items-center gap-2 text-sm text-secondary-wh40k">
          <ExternalLink aria-hidden className="size-4 shrink-0" />
          Guides open in a new tab while you have unsaved edits.
        </p>
      )}
      {filteredBosses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-(--card-border) p-6 text-center text-sm text-secondary-wh40k">
          <h2 className="mb-1 font-semibold text-primary-wh40k">
            {hasFilters ? 'No matching playbooks' : 'No playbooks available'}
          </h2>
          {hasFilters &&
            'Check the spelling or reset your filters to see all bosses.'}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-(--kit-gap)">
          {filteredBosses.map((boss) => (
            <BossCard
              key={boss.id}
              boss={boss}
              separateWindow={separateWindow}
            />
          ))}
        </div>
      )}
      <p className="text-xs text-secondary-wh40k">
        Playbooks {data.version} · Generated {data.generatedAt}
      </p>
    </div>
  )
}
