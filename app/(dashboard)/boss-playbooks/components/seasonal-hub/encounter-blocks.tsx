'use client'

import { formatNumber } from '../../utils/playbook-helpers'

import { useMemo, type ReactNode } from 'react'
import { Stat } from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import {
  AlertTriangle,
  Ban,
  Check,
  Crosshair,
  Percent,
  Skull,
  Users,
  type LucideIcon
} from 'lucide-react'
import clsx from 'clsx'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { HeroUnitPortrait } from '@/app/components/ui/HeroUnitPortrait'
import { useHeroCatalog } from '@/app/lib/catalogs/heroes'
import { sortTeamUnitNamesForDisplay } from '@/app/lib/team-display-order'
import type {
  SeasonalBossCardData,
  SeasonalEncounterData,
  SeasonalHubMetaAtlasTeam
} from '../../seasonal-hub-utils'
import { formatDamage } from './message-state'
import { bossReady } from './boss-state'

export function MiniTeam({
  units,
  compact = false
}: {
  units: string[]
  compact?: boolean
}) {
  const { data: catalog } = useHeroCatalog()
  const displayUnits = useMemo(
    () => sortTeamUnitNamesForDisplay(units, { catalog }),
    [catalog, units]
  )

  if (units.length === 0) return null
  return (
    <div
      className={
        compact
          ? 'flex min-w-0 shrink-0 items-center -space-x-1.5'
          : 'flex min-w-0 flex-wrap items-center gap-1.5'
      }
    >
      {[...new Set(displayUnits)].slice(0, 6).map((unit) => (
        <HeroUnitPortrait
          key={unit}
          unitName={unit}
          className={
            compact ? 'h-6! w-6! ring-1 ring-(--bg-secondary)' : undefined
          }
        />
      ))}
    </div>
  )
}

export function EncounterTitle({
  encounter,
  children
}: {
  encounter: SeasonalEncounterData
  children?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <span aria-hidden className="shrink-0">
        <BossPortrait
          bossName={encounter.bossName}
          lookupName={encounter.portraitLookupName}
          size="medium"
          variant="portrait"
          priority={encounter.encounterIndex === 0}
          lazy={encounter.encounterIndex !== 0}
        />
      </span>
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-secondary-wh40k">
          {children}
          <span className="wrap-anywhere" title={encounter.boardId}>
            {encounter.boardLabel}
          </span>
        </div>
        <h2 className="text-lg leading-tight font-bold wrap-anywhere text-primary-wh40k sm:text-xl">
          {encounter.bossName}
        </h2>
      </div>
    </div>
  )
}

export function MetricsStrip({
  encounter,
  lap
}: {
  encounter: SeasonalEncounterData
  lap: (index: number) => number
}) {
  const metrics = encounter.battleMetrics
  if (!metrics) {
    return (
      <div className="self-center text-sm font-medium text-secondary-wh40k">
        No attacks recorded
      </div>
    )
  }
  const { averageDamage, totalTokens, tokensByLoop } = metrics
  return (
    <div className="flex min-w-0 flex-col justify-center gap-2 @lg/guide:gap-3">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-1 @lg/guide:justify-between">
        <Stat
          label="Avg damage"
          value={
            <span
              title={
                averageDamage == null ? undefined : formatNumber(averageDamage)
              }
            >
              {formatDamage(averageDamage) ?? '—'}
            </span>
          }
          size="lg"
        />
        <Stat
          label="Total damage"
          value={
            <span title={formatNumber(metrics.totalDamage)}>
              {formatDamage(metrics.totalDamage) ?? '—'}
            </span>
          }
          size="lg"
          className="hidden @lg/guide:flex"
        />
        <Stat label="Tokens" value={formatNumber(totalTokens)} size="lg" />
      </div>
      {tokensByLoop.length > 0 && (
        <ul aria-label="Tokens by lap" className="min-w-0 space-y-1">
          {tokensByLoop.map((loop) => {
            const n = lap(loop.loopIndex)
            return (
              <li
                key={loop.loopIndex}
                className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 text-xs tabular-nums text-secondary-wh40k"
              >
                <span>Lap {n}</span>
                <BarMeter
                  size="xs"
                  value={
                    totalTokens > 0 ? (100 * loop.tokens) / totalTokens : 0
                  }
                  ariaLabel={'Share of tokens for lap ' + n}
                  animate={false}
                  showPercentage={false}
                />
                <strong className="text-primary-wh40k">
                  {formatNumber(loop.tokens)}
                </strong>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function MetaTeamBadge({ team }: { team: SeasonalHubMetaAtlasTeam }) {
  if (!team.metaTeam) return null
  return (
    <span className="inline-flex max-w-full items-center rounded-md border border-(--card-border) bg-(--bg-secondary) px-2 py-1 text-xs font-semibold text-primary-wh40k">
      <span className="wrap-anywhere">{team.metaTeam}</span>
    </span>
  )
}

// Per-section state readable with zero taps: a value or icon, with details in the title.
function OpsIndicatorBadge({
  icon: Icon,
  label,
  value
}: {
  icon: LucideIcon
  label: string
  value: string
}) {
  return (
    <span
      title={`${label}: ${value}`}
      className="inline-flex items-center gap-1 rounded-md border border-(--card-border) bg-(--bg-secondary) px-2 py-1 text-xs font-semibold text-secondary-wh40k"
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">{label} </span>
      <span>{value}</span>
    </span>
  )
}

function OpsBehaviourIndicator({
  behaviour,
  threshold
}: {
  behaviour: 'kill' | 'threshold' | 'skip'
  threshold?: number
}) {
  if (behaviour === 'skip') {
    return <OpsIndicatorBadge icon={Ban} label="Behaviour" value="Skipped" />
  }
  if (behaviour === 'threshold') {
    return (
      <OpsIndicatorBadge
        icon={Percent}
        label="Behaviour"
        value={`${threshold ?? 0}% HP`}
      />
    )
  }
  return <OpsIndicatorBadge icon={Skull} label="Behaviour" value="Kill" />
}

export function OpsSummaryRow({
  targetTokens,
  roleSet,
  behaviour,
  threshold
}: {
  targetTokens: number | null
  roleSet?: boolean
  behaviour: 'kill' | 'threshold' | 'skip'
  threshold?: number
}) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <OpsIndicatorBadge
        icon={Crosshair}
        label="Target"
        value={
          targetTokens != null
            ? targetTokens + (targetTokens === 1 ? ' token' : ' tokens')
            : 'No target'
        }
      />
      {roleSet !== undefined && (
        <OpsIndicatorBadge
          icon={Users}
          label="Herald"
          value={roleSet ? 'Role set' : 'No role'}
        />
      )}
      <OpsBehaviourIndicator behaviour={behaviour} threshold={threshold} />
    </span>
  )
}

export function StatusPill({ card }: { card: SeasonalBossCardData }) {
  const ready = bossReady(card)
  const label = ready
    ? 'Main role and token target set'
    : 'Main role or token target missing'
  return (
    <span
      role="img"
      title={label}
      aria-label={label}
      className={clsx(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-primary-wh40k',
        ready
          ? 'border-(--success) bg-[color-mix(in_srgb,var(--success)_14%,transparent)]'
          : 'border-(--warning) bg-[color-mix(in_srgb,var(--warning)_14%,transparent)]'
      )}
    >
      {ready ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <AlertTriangle className="h-3.5 w-3.5" />
      )}
    </span>
  )
}
