'use client'

import type { RefObject } from 'react'
import { ChevronLeft, ChevronRight, Columns2, X } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogDescription,
  RadixDialogHeader,
  RadixDialogTitle
} from '@tacticus/ui-kit/radix-dialog'
import { StarDisplay } from '@/app/components/StarDisplay'
import { getRankName } from '../utils/roster-helpers'
import {
  getFrameUrl,
  getPortraitUrl,
  TILE_ASPECT_RATIO
} from '../utils/tile-art'
import type { ProcessedRosterUnit } from '../_lib/process-units'
import { rosterFactionLabel } from '../_lib/roster-constants'

interface HeroDetailSheetProps {
  unit: ProcessedRosterUnit
  comparison: ProcessedRosterUnit | null
  index: number
  total: number
  onMove: (index: number) => void
  onCompare?: () => void
  onClear: () => void
  onClose: () => void
  opener: RefObject<HTMLButtonElement | null>
}

function Portrait({ unit }: { unit: ProcessedRosterUnit }) {
  const portrait = getPortraitUrl(unit.id)
  const src = portrait ?? unit.iconUrl
  return (
    <div
      className="relative mx-auto w-[clamp(4rem,12dvh,7rem)] shrink-0"
      style={{ aspectRatio: TILE_ASPECT_RATIO }}
    >
      <div
        className="absolute overflow-hidden bg-(--bg-secondary)"
        style={{ inset: '3.2% 3.7%' }}
      >
        {src ? (
          <img
            src={src}
            alt=""
            className={`size-full ${portrait ? 'object-cover' : 'object-contain p-2'}`}
          />
        ) : (
          <span className="grid h-full place-items-center text-xl font-semibold text-secondary-wh40k">
            {unit.name.slice(0, 2)}
          </span>
        )}
      </div>
      <img
        src={getFrameUrl(unit.rarity)}
        alt=""
        className="pointer-events-none absolute inset-0 size-full select-none"
      />
    </div>
  )
}

function Character({
  unit,
  paired
}: {
  unit: ProcessedRosterUnit
  paired: boolean
}) {
  return (
    <div
      className={
        paired ? 'min-w-0 text-center' : 'flex min-w-0 items-center gap-4'
      }
    >
      <Portrait unit={unit} />
      <div className={paired ? 'mt-2' : 'min-w-0 flex-1'}>
        <div className="text-sm font-semibold wrap-anywhere text-primary-wh40k">
          {paired ? unit.name : unit.rarity}
        </div>
        <p className="text-xs wrap-anywhere text-secondary-wh40k">
          {rosterFactionLabel(unit.faction)} · {unit.grandAlliance}
        </p>
        <div className={`mt-1 flex ${paired ? 'justify-center' : ''}`}>
          <StarDisplay progressionIndex={unit.progressionIndex} size="sm" />
        </div>
      </div>
    </div>
  )
}

type StatRow = {
  label: string
  visible?: (units: ProcessedRosterUnit[]) => boolean
  read: (unit: ProcessedRosterUnit) => string | number | undefined
}
const fields: StatRow[] = [
  { label: 'Rank', read: (unit) => getRankName(unit.rank) },
  {
    label: 'Rarity',
    visible: (units) => units.length > 1,
    read: (unit) => unit.rarity
  },
  { label: 'Level', read: (unit) => unit.xpLevel },
  { label: 'Active', read: (unit) => unit.abilities?.[0]?.level },
  { label: 'Passive', read: (unit) => unit.abilities?.[1]?.level },
  { label: 'Shards', read: (unit) => unit.shards },
  {
    label: 'Mythic shards',
    visible: (units) => units.some((unit) => unit.mythicShards != null),
    read: (unit) => unit.mythicShards
  }
]

function Details({ units }: { units: ProcessedRosterUnit[] }) {
  const columns: DataTableColumn<StatRow>[] = [
    {
      key: 'stat',
      header: 'Stat',
      className: 'w-[29%] max-[360px]:text-xs max-[360px]:px-1',
      sortable: false,
      render: (row) => row.label
    },
    ...units.map((unit, index): DataTableColumn<StatRow> => ({
      key: 'unit-' + index,
      header: unit.name,
      align: 'center',
      sortable: false,
      className:
        'wrap-anywhere text-primary-wh40k font-semibold max-[360px]:text-xs max-[360px]:px-1',
      render: (row) =>
        row.read(unit) ?? (
          <span className="text-xs font-normal text-secondary-wh40k">
            Not recorded
          </span>
        )
    }))
  ]
  return (
    <DataTable
      rows={fields.filter((row) => row.visible?.(units) ?? true)}
      columns={columns}
      rowKey={(row) => row.label}
      density="compact"
      tableClassName="table-fixed"
      className="overflow-hidden rounded-lg border border-(--card-border)"
    />
  )
}

const stepClass =
  'grid size-11 shrink-0 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k enabled:hover:bg-(--hover-bg) disabled:opacity-40'

/** The pinned character stays fixed while the reader steps through the filtered order. */
export function HeroDetailSheet({
  unit,
  comparison,
  index,
  total,
  onMove,
  onCompare,
  onClear,
  onClose,
  opener
}: HeroDetailSheetProps) {
  const paired = comparison !== null && comparison.id !== unit.id
  const shown = paired ? [comparison, unit] : [unit]
  const move = (step: number) => {
    const next = index + step
    if (next >= 0 && next < total) onMove(next)
  }
  return (
    <RadixDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <RadixDialogContent
        className="gap-3 p-3 sm:p-5"
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault()
            opener.current.focus()
          }
        }}
        onKeyDown={(event) => {
          if (
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.defaultPrevented
          )
            return
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          move(event.key === 'ArrowLeft' ? -1 : 1)
        }}
      >
        <RadixDialogHeader>
          <RadixDialogTitle>
            {paired ? 'Compare characters' : unit.name}
          </RadixDialogTitle>
          <RadixDialogDescription className="sr-only">
            Use Previous and Next or the arrow keys to browse the filtered
            roster.
          </RadixDialogDescription>
        </RadixDialogHeader>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className={stepClass}
            aria-label="Previous character"
            disabled={index <= 0}
            onClick={() => move(-1)}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <span
            role="status"
            aria-atomic="true"
            className="text-center text-sm font-medium tabular-nums text-secondary-wh40k"
          >
            <span className="sr-only">{unit.name}, </span>
            {index + 1} of {total}
          </span>
          <button
            type="button"
            className={stepClass}
            aria-label="Next character"
            disabled={index + 1 >= total}
            onClick={() => move(1)}
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className={paired ? 'grid grid-cols-2 gap-3' : 'min-w-0'}>
          {shown.map((character) => (
            <Character key={character.id} unit={character} paired={paired} />
          ))}
        </div>
        <Details units={shown} />
        {(comparison || onCompare) && (
          <button
            type="button"
            onClick={comparison ? onClear : onCompare}
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
          >
            {comparison ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Columns2 className="size-4" aria-hidden="true" />
            )}
            {comparison ? 'Clear comparison' : 'Compare with another character'}
          </button>
        )}
      </RadixDialogContent>
    </RadixDialog>
  )
}
