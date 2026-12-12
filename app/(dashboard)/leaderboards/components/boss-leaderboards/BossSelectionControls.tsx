'use client'

import { Chip, Panel, SegmentedToggle } from '@tacticus/ui-kit'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { RarityFilterControls } from '@/app/components/filters/RarityFilterControls'
import { SinglePassStageFilter } from '@/app/components/filters/SinglePassStageFilter'
import {
  getBossId,
  getEncounterDisplayName,
  type BossSummary,
  type RankBy
} from './model'

const RANK_OPTIONS: Array<{ value: RankBy; label: string }> = [
  { value: 'max', label: 'Max Damage' },
  { value: 'avg', label: 'Avg Damage' }
]

interface BossSelectionControlsProps {
  contextLabel: string
  season: string
  bossCount: number
  availableRarities: Rarity[]
  selectedRarities: Rarity[]
  defaultRarities: Rarity[]
  rarityCounts: Partial<Record<Rarity, number>>
  onRaritiesChange: (rarities: Rarity[]) => void
  onRaritiesReset: () => void
  singlePassStages: readonly string[]
  includeSinglePass: boolean
  onIncludeSinglePassChange: (included: boolean) => void
  rankBy: RankBy
  onRankByChange: (rankBy: RankBy) => void
  levels: string[]
  activeLevel: string
  bossesByLevel: Record<string, BossSummary[]>
  selectedBossId: string
  onBossSelect: (bossId: string) => void
}

function sameSet(a: readonly Rarity[], b: readonly Rarity[]) {
  return a.length === b.length && a.every((value) => b.includes(value))
}

function ControlLabel({ children }: { children: string }) {
  return (
    <span className="hidden text-xs font-medium text-secondary-wh40k sm:inline">
      {children}
    </span>
  )
}

/**
 * Title block plus one compact toolbar: boss level and rank basis stay visible;
 * rarity and single-pass stages share the row from `sm` up and collapse behind
 * the filter disclosure on phones.
 */
export function BossSelectionControls({
  contextLabel,
  season,
  bossCount,
  availableRarities,
  selectedRarities,
  defaultRarities,
  rarityCounts,
  onRaritiesChange,
  onRaritiesReset,
  singlePassStages,
  includeSinglePass,
  onIncludeSinglePassChange,
  rankBy,
  onRankByChange,
  levels,
  activeLevel,
  bossesByLevel,
  selectedBossId,
  onBossSelect
}: BossSelectionControlsProps) {
  const activeBosses = [...(bossesByLevel[activeLevel] ?? [])].sort((a, b) => {
    if (a.encounterId !== b.encounterId) return a.encounterId - b.encounterId
    return a.Name.localeCompare(b.Name)
  })
  const hasRarityControl = availableRarities.length > 0
  const hasStageControl = singlePassStages.length > 0
  const rarityActive =
    hasRarityControl &&
    selectedRarities.length > 0 &&
    !sameSet(selectedRarities, defaultRarities)
  const activeSecondaryCount =
    (rarityActive ? 1 : 0) + (hasStageControl && includeSinglePass ? 1 : 0)

  const primary = (
    <>
      {levels.length > 0 && activeLevel && (
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <ControlLabel>Level</ControlLabel>
          <SegmentedToggle
            label="Boss level"
            options={levels.map((level) => ({ value: level, label: level }))}
            value={activeLevel}
            onChange={(level) => {
              const firstBoss = bossesByLevel[level]?.[0]
              if (firstBoss) onBossSelect(getBossId(firstBoss))
            }}
            className="min-w-0 [&_button]:whitespace-nowrap"
          />
        </div>
      )}
      <div className="flex min-w-0 max-w-full items-center gap-2">
        <ControlLabel>Rank by</ControlLabel>
        <SegmentedToggle
          label="Rank by"
          options={RANK_OPTIONS}
          value={rankBy}
          onChange={onRankByChange}
          className="[&_button]:whitespace-nowrap"
        />
      </div>
    </>
  )

  const secondary =
    hasRarityControl || hasStageControl ? (
      <>
        {hasRarityControl && (
          <RarityFilterControls
            availableRarities={availableRarities}
            selectedRarities={selectedRarities}
            defaultRarities={defaultRarities}
            onChange={onRaritiesChange}
            onReset={onRaritiesReset}
            counts={rarityCounts}
            hideIfSingle={false}
          />
        )}
        <SinglePassStageFilter
          singlePassStages={singlePassStages}
          included={includeSinglePass}
          onChange={onIncludeSinglePassChange}
        />
      </>
    ) : undefined

  return (
    <div>
      <h2 className="sr-only">Boss Leaderboards</h2>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <Chip>{contextLabel}</Chip>
        <Chip>Season {season}</Chip>
        <Chip>
          {bossCount} {bossCount === 1 ? 'boss' : 'bosses'} found
        </Chip>
      </div>

      <Panel aria-label="Boss leaderboard filters">
        <FilterBar
          primaryFilters={primary}
          secondaryFilters={secondary}
          secondaryLabel="Filters"
          secondaryInlineOnWide
          activeSecondaryCount={activeSecondaryCount}
          onReset={() => {
            onRaritiesReset()
            onIncludeSinglePassChange(false)
          }}
        />
        {activeLevel && activeBosses.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-(--card-border) pt-2">
            <ControlLabel>Boss</ControlLabel>
            {activeBosses.map((boss) => {
              const bossId = getBossId(boss)
              return (
                <button
                  key={bossId}
                  type="button"
                  aria-pressed={selectedBossId === bossId}
                  onClick={() => onBossSelect(bossId)}
                  className={`min-h-11 min-w-0 flex-1 rounded-lg border py-1 pl-1.5 pr-2 text-left text-xs transition-colors sm:flex-initial sm:text-sm ${
                    selectedBossId === bossId
                      ? 'border-(--accent) bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] font-semibold text-primary-wh40k inset-ring-1 inset-ring-(--accent)'
                      : 'border-(--card-border) bg-(--card-bg) text-primary-wh40k hover:bg-(--hover-bg)'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="shrink-0" aria-hidden>
                      <BossPortrait
                        bossName={boss.Name}
                        size="small"
                        variant="icon"
                        lazy={false}
                      />
                    </span>
                    <span className="wrap-anywhere">
                      {getEncounterDisplayName(boss.Name, boss.encounterId)}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </Panel>
    </div>
  )
}
