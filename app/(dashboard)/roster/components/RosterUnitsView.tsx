'use client'

import { useState, useRef } from 'react'
import { Columns2, Filter, X } from 'lucide-react'
import { DataTable, EmptyState, type DataTableColumn } from '@tacticus/ui-kit'
import { StarDisplay } from '@/app/components/StarDisplay'
import { FactionIcon } from './FactionIcon'
import { AllianceIcon } from './AllianceIcon'
import { RankIcon } from './RankIcon'
import { HeroTile } from './HeroTile'
import { rosterFactionLabel } from '../_lib/roster-constants'
import { AbilityBadges, LevelChip } from './AbilityBadges'
import { HeroDetailSheet } from './HeroDetailSheet'
import {
  getRarityBorderColor,
  getRankName,
  type UnitRarity
} from '../utils/roster-helpers'
import { getPortraitUrl } from '../utils/tile-art'
import type { ProcessedRosterUnit } from '../_lib/process-units'
import type { RosterViewMode, SortField } from '../_lib/roster-constants'
import type { RosterFiltersApi } from '../_lib/useRosterFilters'

function HeroIcon({
  name,
  unitId,
  rarity,
  iconUrl
}: {
  name: string
  unitId: string
  rarity: UnitRarity
  iconUrl: string | null
}) {
  const borderColor = getRarityBorderColor(rarity)
  // Same rectangular art as the tiles, centre-cropped; the round icon is the fallback.
  const artUrl = getPortraitUrl(unitId) ?? iconUrl

  if (artUrl) {
    return (
      <img
        src={artUrl}
        alt={name}
        className={`w-10 h-10 text-xs rounded-lg border-2 shrink-0 object-cover ${borderColor}`}
        loading="lazy"
      />
    )
  }

  return (
    <div
      className={`w-10 h-10 text-xs rounded-lg bg-(--bg-secondary) border-2 flex items-center justify-center text-secondary-wh40k shrink-0 ${borderColor}`}
    >
      {name.slice(0, 2)}
    </div>
  )
}

// Static columns need their own key literals so DataTable keys stay unique.
type RosterColumnKey = SortField | 'stars' | 'rarity' | 'shards' | 'abilities'

interface RosterUnitsViewProps {
  units: ProcessedRosterUnit[]
  totalFilteredCount: number
  /** Browse across page boundaries, without losing the page underneath. */
  detailUnits?: ProcessedRosterUnit[]
  totalCount?: number
  viewMode: RosterViewMode
  rf: RosterFiltersApi
}

export function RosterUnitsView({
  units,
  totalFilteredCount,
  detailUnits = units,
  totalCount,
  viewMode,
  rf
}: RosterUnitsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [comparison, setComparison] = useState<ProcessedRosterUnit | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const select = (unit: ProcessedRosterUnit, button: HTMLButtonElement) => {
    opener.current = button
    setSelectedId(unit.id)
  }
  const browse =
    comparison && comparison.id !== selectedId
      ? detailUnits.filter((item) => item.id !== comparison.id)
      : detailUnits
  const selectedIndex = browse.findIndex((item) => item.id === selectedId)
  const selected = browse[selectedIndex]
  const compare = () => {
    if (!selected) return
    setComparison(selected)
    setSelectedId(
      (browse[selectedIndex + 1] ?? browse[selectedIndex - 1])?.id ?? null
    )
  }
  const nameButton = (unit: ProcessedRosterUnit) => (
    <div className="relative flex min-w-0 items-center gap-2 rounded-lg focus-within:ring-2 focus-within:ring-(--primary)">
      <span aria-hidden="true">
        <HeroIcon
          name={unit.name}
          unitId={unit.id}
          rarity={unit.rarity}
          iconUrl={unit.iconUrl}
        />
      </span>
      <button
        type="button"
        aria-label={`${unit.name} details`}
        title={unit.id}
        onClick={(event) => select(unit, event.currentTarget)}
        className="min-h-11 min-w-0 text-left font-medium wrap-anywhere text-primary-wh40k after:absolute after:inset-0 hover:underline focus-visible:outline-hidden"
      >
        {unit.name}
      </button>
    </div>
  )

  // `units` is already the sorted, paginated slice, so DataTable renders it verbatim.
  const columns: DataTableColumn<ProcessedRosterUnit, RosterColumnKey>[] = [
    {
      key: 'name',
      header: 'Name',
      render: nameButton
    },
    {
      // Left-aligned header over centred cells (`align` would centre both).
      key: 'faction',
      header: 'Faction',
      render: (unit) => (
        <div className="flex justify-center">
          <FactionIcon faction={unit.faction} size="sm" />
        </div>
      )
    },
    {
      key: 'grandAlliance',
      header: 'Alliance',
      render: (unit) => (
        <div className="flex justify-center">
          <AllianceIcon alliance={unit.grandAlliance} size="sm" />
        </div>
      )
    },
    {
      key: 'rank',
      header: 'Rank',
      align: 'center',
      render: (unit) => <RankIcon rank={unit.rank} size="sm" />
    },
    {
      key: 'stars',
      header: 'Stars',
      align: 'center',
      sortable: false,
      render: (unit) => (
        <StarDisplay progressionIndex={unit.progressionIndex} size="sm" />
      )
    },
    {
      key: 'xpLevel',
      header: 'Level',
      align: 'center',
      render: (unit) => <LevelChip level={unit.xpLevel} />
    },
    {
      key: 'rarity',
      header: 'Rarity',
      align: 'center',
      sortable: false,
      render: (unit) => (
        <span className="text-xs font-medium text-primary-wh40k">
          {unit.rarity}
        </span>
      )
    },
    {
      key: 'shards',
      header: 'Shards',
      align: 'center',
      sortable: false,
      render: (unit) => (
        <>
          {unit.shards}
          {unit.mythicShards ? (
            <span className="text-secondary-wh40k ml-1">
              +{unit.mythicShards}
            </span>
          ) : null}
        </>
      )
    },
    {
      key: 'abilities',
      header: 'Abilities',
      align: 'center',
      sortable: false,
      render: (unit) => <AbilityBadges abilities={unit.abilities ?? []} />
    }
  ]

  return (
    <>
      {comparison && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-(--primary) bg-(--card-bg) px-3 py-1 text-sm text-primary-wh40k">
          <Columns2 className="size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 wrap-anywhere" role="status">
            Comparing with <strong>{comparison.name}</strong>. Open another
            character.
          </p>
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg)"
            onClick={() => setComparison(null)}
            aria-label="Clear comparison"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {viewMode === 'grid' && (
        <div
          className="grid grid-cols-3 gap-x-2 gap-y-3 min-[380px]:grid-cols-4 min-[520px]:grid-cols-5 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-8 lg:gap-x-3 xl:grid-cols-10"
          data-testid="roster-portraits"
        >
          {units.map((unit) => (
            <HeroTile
              key={unit.id}
              name={unit.name}
              unitId={unit.id}
              iconUrl={unit.iconUrl}
              rarity={unit.rarity}
              rank={unit.rank}
              xpLevel={unit.xpLevel}
              progressionIndex={unit.progressionIndex}
              shards={unit.shards}
              mythicShards={unit.mythicShards}
              abilities={unit.abilities ?? []}
              onSelect={(event) => select(unit, event.currentTarget)}
            />
          ))}
        </div>
      )}

      {viewMode === 'table' && totalFilteredCount > 0 && (
        <div className="min-w-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg)">
          <DataTable
            mobileCard={(unit) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  {nameButton(unit)}
                  <LevelChip level={unit.xpLevel} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    {unit.rarity} · {getRankName(unit.rank)}
                  </span>
                  <AbilityBadges abilities={unit.abilities ?? []} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-secondary-wh40k">
                  <span>
                    {rosterFactionLabel(unit.faction)} · {unit.grandAlliance}
                  </span>
                  <span>
                    {unit.shards} shards
                    {unit.mythicShards ? ` + ${unit.mythicShards} mythic` : ''}
                  </span>
                </div>
                <StarDisplay
                  progressionIndex={unit.progressionIndex}
                  size="sm"
                />
              </div>
            )}
            rows={units}
            columns={columns}
            rowKey={(unit) => unit.id}
            sort={{ key: rf.sortField, direction: rf.sortDirection }}
            onSortChange={(next) => {
              // Unsortable columns never reach onSortChange, so the cast is safe; the hook picks direction.
              rf.handleSort(next.key as SortField)
            }}
            externallySorted
            // The "no matches" message is outside the table; suppress DataTable's EmptyState.
            empty={<></>}
          />
        </div>
      )}

      {totalFilteredCount === 0 && (
        <EmptyState
          icon={Filter}
          title={
            totalCount === 0
              ? 'No characters in this roster yet'
              : 'No characters match your filters'
          }
        >
          {totalCount === 0
            ? 'Refresh the roster when new characters are available.'
            : 'Try a shorter name or reset the filters above.'}
        </EmptyState>
      )}

      {selected && (
        <HeroDetailSheet
          unit={selected}
          comparison={comparison}
          index={selectedIndex}
          total={browse.length}
          opener={opener}
          onMove={(index) => setSelectedId(browse[index]?.id ?? null)}
          onCompare={totalCount === 1 ? undefined : compare}
          onClear={() => setComparison(null)}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  )
}
