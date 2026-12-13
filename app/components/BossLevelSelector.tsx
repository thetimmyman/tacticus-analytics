'use client'

import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal
} from 'lucide-react'
import { Button, Chip, PageHeader, Panel } from '@tacticus/ui-kit'
import { getRarityConfig } from '@tacticus/app-core/rarity-utils'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import { SinglePassStageFilter } from '@/app/components/filters/SinglePassStageFilter'
import { RarityFilterControls } from '@/app/components/filters/RarityFilterControls'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  stageCatalogue,
  type BossStage,
  type StageChange,
  type StageHit,
  type StageSelection
} from './boss-performance/stages'

export interface BossScope {
  selectedGuild: string
  selectedSeason: string
  clusterCode?: string | null
  guildLabel: string
}

export async function readBossStages({
  selectedGuild,
  selectedSeason,
  clusterCode
}: BossScope) {
  const { dbClient } = await import('@/app/lib/db/client')
  const client = dbClient()
  const records = await completeRows<StageHit & { id: number }>(
    (from, to) => {
      let query = client
        .from('EOT_GR_data')
        .select('id,rarity,set,Name,type,loopIndex,encounterId', {
          count: 'exact'
        })
        .eq('Guild', selectedGuild)
        .eq('Season', selectedSeason)
        .eq('damageType', 'Battle')
      if (clusterCode) query = query.eq('cluster_code', clusterCode)
      return query.order('id').range(from, to)
    },
    (row) => row.id
  )
  return stageCatalogue(records)
}

export function useBossStages(scope: BossScope) {
  return useQuery({
    queryKey: [
      'boss-stages',
      scope.selectedGuild,
      scope.selectedSeason,
      scope.clusterCode
    ],
    queryFn: () => readBossStages(scope),
    staleTime: 120000,
    retry: 1
  })
}

function StageButton({
  stage,
  repeated,
  active,
  onSelect
}: {
  stage: BossStage
  repeated: boolean
  active: boolean
  onSelect: () => void
}) {
  const color = getRarityConfig(stage.rarity).color
  return (
    <button
      type="button"
      aria-pressed={active}
      title={stage.rarity + ' · ' + stage.name}
      onClick={onSelect}
      className={
        'group flex min-h-14 min-w-0 items-center gap-2 rounded-xl border p-1.5 text-left text-primary-wh40k transition-colors hover:bg-(--hover-bg) ' +
        (active
          ? 'border-(--accent) bg-[color-mix(in_srgb,var(--accent)_11%,var(--card-bg))] ring-1 ring-inset ring-(--accent)'
          : 'border-(--card-border) bg-(--card-bg)')
      }
    >
      <span aria-hidden className="shrink-0">
        <BossPortrait
          bossName={stage.name}
          lookupName={stage.slug}
          variant="portrait"
          lazy={false}
          size="small"
          className="size-10!"
        />
      </span>
      <span className="min-w-0 grow">
        <span className="flex items-center gap-1.5 font-semibold tabular-nums text-sm">
          <span
            className="size-2 shrink-0 rounded-full"
            aria-hidden
            style={{ backgroundColor: color }}
          />
          {stage.code}
          {active && (
            <Check
              aria-hidden
              strokeWidth={3}
              className="ml-auto mr-0.5 size-3.5 text-(--accent)"
            />
          )}
        </span>
        <span
          className={
            'line-clamp-2 text-xs leading-tight wrap-anywhere ' +
            (active
              ? 'font-semibold'
              : 'text-secondary-wh40k group-hover:text-primary-wh40k')
          }
        >
          {stage.name}
        </span>
        {repeated && (
          <span className="mt-1 block text-xs font-medium tabular-nums text-secondary-wh40k">
            {stage.main} main · {stage.primes} prime
          </span>
        )}
      </span>
    </button>
  )
}

function PhoneSelector({
  id,
  stages,
  active,
  select
}: {
  id: string
  stages: BossStage[]
  active?: BossStage
  select: (code: string) => void
}) {
  const index = active ? stages.indexOf(active) : -1
  const previous = index > 0 ? stages[index - 1] : undefined
  const next = index >= 0 ? stages[index + 1] : undefined
  return (
    <div className="flex min-w-0 items-center gap-1.5 sm:hidden">
      {active && (
        <Button
          type="button"
          variant="outline"
          aria-label="Previous stage"
          disabled={!previous}
          onClick={() => previous && select(previous.code)}
          className="size-11 min-h-11 shrink-0 p-0!"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Button>
      )}
      <select
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--card-bg) pl-2 text-base font-medium text-primary-wh40k [--select-arrow-space:1.6rem] [background-size:16px_16px] [background-position:right_4px_center]"
        id={id}
        aria-label="Boss level"
        value={active?.code ?? ''}
        onChange={(event) => select(event.target.value)}
      >
        {!active && (
          <option disabled value="">
            Choose a level
          </option>
        )}
        {stages.map((stage) => (
          <option key={stage.code} value={stage.code}>
            {stage.code} · {stage.name}
          </option>
        ))}
      </select>
      {active && (
        <Button
          type="button"
          variant="outline"
          aria-label="Next stage"
          disabled={!next}
          onClick={() => next && select(next.code)}
          className="size-11 min-h-11 shrink-0 p-0!"
        >
          <ChevronRight aria-hidden className="size-5" />
        </Button>
      )}
    </div>
  )
}
export default function BossLevelSelector({
  scope,
  state,
  change
}: {
  scope: BossScope
  state: StageSelection
  change: (next: StageChange) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const {
    available,
    selected,
    levels,
    stages,
    singlePass,
    include,
    matches,
    active
  } = state
  const repeated = matches.length > 1
  const shown = repeated ? matches : levels
  const counts = Object.fromEntries(
    available.map((item) => [
      item,
      stages.filter(
        (stage) => stage.rarity === item && (include || !stage.earlier)
      ).length
    ])
  )
  function select(code: string) {
    if (code !== active?.code) change({ code })
    if (repeated)
      requestAnimationFrame(() =>
        document.getElementById(id + '-phone')?.focus({ preventScroll: true })
      )
  }
  const controls =
    stages.length > 0 &&
    !repeated &&
    (singlePass.length > 0 || available.length > 1)
  return (
    <>
      <PageHeader
        title="Boss performance"
        className="mb-0"
        meta={
          <>
            <Chip>Season {scope.selectedSeason}</Chip>
            <span className="text-sm wrap-anywhere text-secondary-wh40k">
              {scope.guildLabel}
            </span>
          </>
        }
        actions={
          controls && (
            <>
              <span className="mr-auto text-xs font-medium tabular-nums text-secondary-wh40k sm:mr-1">
                {levels.length} of {stages.length} stages
              </span>
              <Button
                type="button"
                className="min-h-11 gap-2 text-sm"
                variant="outline"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen((value) => !value)}
              >
                <SlidersHorizontal aria-hidden className="size-4" />
                Filter stages
              </Button>
            </>
          )
        }
      />
      {controls && (
        <div id={id} hidden={!open}>
          <Panel as="div">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-2">
                <SinglePassStageFilter
                  singlePassStages={singlePass}
                  included={include}
                  onChange={(value) => change({ include: value })}
                  className="[&_button]:max-w-full [&_span]:wrap-anywhere"
                />
                <RarityFilterControls
                  availableRarities={available}
                  selectedRarities={selected}
                  defaultRarities={state.defaults}
                  counts={counts}
                  onChange={(rarities) => change({ rarities })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 text-sm"
                onClick={() => change({ reset: true })}
              >
                Reset stages
              </Button>
            </div>
          </Panel>
        </div>
      )}
      {shown.length > 0 && (
        <div role="group" aria-label="Raid stages" className="space-y-2">
          {!active && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-primary-wh40k">
              <p role="status" className="min-w-0 wrap-anywhere">
                {repeated
                  ? (state.primeName || matches[0]?.name || 'This boss') +
                    ' appears at ' +
                    matches.length +
                    ' levels. Choose one to view its report.'
                  : 'No stage matches this link. Choose a level for this season.'}
              </p>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 text-sm"
                onClick={() => change({ reset: true })}
              >
                Default view
              </Button>
            </div>
          )}
          {!repeated && (
            <PhoneSelector
              id={id + '-phone'}
              stages={shown}
              active={active}
              select={select}
            />
          )}
          <div
            className={
              (repeated
                ? 'grid grid-cols-1 min-[23rem]:grid-cols-2'
                : 'hidden') +
              ' gap-1.5 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(min(100%,9.25rem),1fr))]'
            }
          >
            {shown.map((stage) => (
              <StageButton
                key={stage.code}
                stage={stage}
                repeated={repeated}
                active={active?.code === stage.code}
                onSelect={() => select(stage.code)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  )
}
