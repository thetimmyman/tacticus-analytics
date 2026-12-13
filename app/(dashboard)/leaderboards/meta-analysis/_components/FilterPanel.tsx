'use client'

import Link from 'next/link'
import { Check, RefreshCw } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'
import { Button, Panel } from '@tacticus/ui-kit'
import { RARITY_HIERARCHY, type Rarity } from '@tacticus/app-core/rarity-utils'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { RarityFilterControls } from '@/app/components/filters/RarityFilterControls'
import { SinglePassStageFilter } from '@/app/components/filters/SinglePassStageFilter'
import {
  META_ANALYSIS_GLOBAL_SCOPE_NOTICE,
  META_ANALYSIS_MY_GUILD_HREF,
  META_ANALYSIS_MY_GUILD_LINK_LABEL,
  type MetaAnalysisScope
} from '@/app/lib/meta/meta-analysis-scope'
import { defaultRarities } from '../_utils/analysis'

export interface FilterPanelProps {
  scope: MetaAnalysisScope | null
  selectedRarities: Rarity[]
  setSelectedRarities: (value: Rarity[]) => void
  availableLevels: string[]
  levelFilter: string
  setLevelFilter: (value: string) => void
  availableMetaTeams: string[]
  selectedMetaTeams: Set<string>
  setSelectedMetaTeams: Dispatch<SetStateAction<Set<string>>>
  recommendedLoading: boolean
  onRefresh: () => void
  onReset?: () => void
  season?: string
  showAllStages?: boolean
  singlePassStages?: string[]
  includeSinglePass?: boolean
  setIncludeSinglePass?: (value: boolean) => void
}

export function FilterPanel({
  scope,
  selectedRarities,
  setSelectedRarities,
  availableLevels,
  levelFilter,
  setLevelFilter,
  availableMetaTeams,
  selectedMetaTeams,
  setSelectedMetaTeams,
  recommendedLoading,
  onRefresh,
  onReset,
  season,
  showAllStages = true,
  singlePassStages = [],
  includeSinglePass = false,
  setIncludeSinglePass
}: FilterPanelProps) {
  const categories = [
    ...new Set([...availableMetaTeams, ...selectedMetaTeams])
  ].sort()
  const extra =
    selectedMetaTeams.size +
    Number(selectedRarities.join() !== defaultRarities.join()) +
    Number(includeSinglePass)
  const total = extra + Number(showAllStages && levelFilter !== 'all')
  const hasStage =
    levelFilter === 'all' || availableLevels.includes(levelFilter)
  return (
    <Panel as="div">
      <FilterBar
        primaryFilters={
          <>
            <label className="flex min-h-11 min-w-0 items-center gap-2 text-sm font-semibold">
              <span className="max-sm:sr-only">Stage</span>
              <select
                aria-label="Stage"
                className="min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base text-(--input-text) max-sm:[--select-arrow-space:1.5rem] max-sm:[background-size:16px_16px] max-sm:[background-position:right_4px_center] sm:text-sm"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
              >
                {(showAllStages || levelFilter === 'all') && (
                  <option value="all">
                    {showAllStages ? 'All stages' : 'Choose a stage'}
                  </option>
                )}
                {!hasStage && (
                  <option value={levelFilter}>{levelFilter}</option>
                )}
                {availableLevels.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </label>
          </>
        }
        activeSecondaryCount={extra}
        activeCount={total}
        secondaryLabel="Filters"
        onReset={onReset}
        actions={
          <Button
            type="button"
            variant="outline"
            className="min-h-11 min-w-11 gap-2 text-sm max-sm:p-0!"
            onClick={onRefresh}
            disabled={recommendedLoading}
          >
            <RefreshCw
              aria-hidden
              className={
                'size-4 ' +
                (recommendedLoading ? 'motion-safe:animate-spin' : '')
              }
            />
            <span className="max-sm:sr-only">Refresh</span>
          </Button>
        }
        secondaryFilters={
          <div className="grid w-full min-w-0 gap-2">
            {setIncludeSinglePass && (
              <SinglePassStageFilter
                singlePassStages={singlePassStages}
                included={includeSinglePass}
                onChange={setIncludeSinglePass}
                label=""
              />
            )}
            <RarityFilterControls
              compact
              availableRarities={RARITY_HIERARCHY}
              defaultRarities={defaultRarities}
              selectedRarities={selectedRarities}
              onRarityChange={setSelectedRarities}
              label="Rarity"
            />
            {!!categories.length && (
              <div
                role="group"
                aria-label="Team categories"
                className="flex flex-wrap items-center gap-1.5"
              >
                <span className="mr-1 text-xs font-medium text-secondary-wh40k max-sm:basis-full">
                  Category
                </span>
                {categories.map((team) => {
                  const on = selectedMetaTeams.has(team)
                  return (
                    <button
                      key={team}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setSelectedMetaTeams((old) => {
                          const next = new Set(old)
                          if (next.has(team)) next.delete(team)
                          else next.add(team)
                          return next
                        })
                      }
                      className={
                        'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold wrap-anywhere hover:inset-ring-2 ' +
                        (on
                          ? 'border-(--primary) bg-[color-mix(in_srgb,var(--primary)_10%,transparent)]'
                          : 'border-(--card-border)')
                      }
                    >
                      {on && <Check aria-hidden className="size-4 shrink-0" />}
                      {team}
                    </button>
                  )
                })}
                {!!selectedMetaTeams.size && (
                  <button
                    type="button"
                    onClick={() => setSelectedMetaTeams(new Set())}
                    className="min-h-11 rounded-lg px-2 text-sm text-secondary-wh40k hover:inset-ring-2"
                  >
                    Clear categories
                  </button>
                )}
              </div>
            )}
          </div>
        }
      />
      {scope === 'global' && (
        <div
          data-testid="meta-analysis-scope-notice"
          className="-mb-1.5 mt-1 flex flex-wrap items-center justify-between gap-x-2 border-t border-(--card-border) text-sm text-secondary-wh40k"
        >
          <p>
            <span className="max-sm:sr-only">
              {META_ANALYSIS_GLOBAL_SCOPE_NOTICE}
            </span>
            <span aria-hidden className="text-xs sm:hidden">
              Global · All guilds
            </span>
          </p>
          <Link
            href={
              META_ANALYSIS_MY_GUILD_HREF +
              (season ? '&season=' + encodeURIComponent(season) : '')
            }
            className="inline-flex min-h-11 items-center rounded-md text-xs font-semibold text-(--accent) sm:text-sm underline-offset-4 hover:underline"
          >
            {META_ANALYSIS_MY_GUILD_LINK_LABEL}
          </Link>
        </div>
      )}
    </Panel>
  )
}
