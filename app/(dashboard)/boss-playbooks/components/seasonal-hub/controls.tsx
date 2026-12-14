'use client'

import { formatNumber } from '../../utils/playbook-helpers'

import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, Plus, Settings2, X } from 'lucide-react'
import clsx from 'clsx'
import { SegmentedToggle } from '@tacticus/ui-kit'
import type { PingMode } from '@/app/lib/boss-ops/encounter-ops-types'
import type { SeasonalEncounterData } from '../../seasonal-hub-utils'
import {
  MAX_CUSTOM_LINKS,
  MESSAGE_INCLUDE_OPTIONS,
  type EncounterLinkTargets,
  type EncounterMessageState,
  type MessageIncludeOption
} from './types'
import {
  addCustomLink,
  isValidHttpUrl,
  removeCustomLink,
  updateCustomLink
} from './message-state'
import {
  EncounterTitle,
  MetaTeamBadge,
  MetricsStrip,
  MiniTeam
} from './encounter-blocks'
import { formatDamage } from './message-state'
import { EncounterReplays } from './EncounterReplays'
import { PlaybookMap } from '../PlaybookMap'

function EncounterBenchmark({
  encounter
}: {
  encounter: SeasonalEncounterData
}) {
  const team = encounter.metaAtlasTopTeam
  if (!team || !team.units.length) return null
  const benchmark = team.damageP90 ?? team.damageP75 ?? team.damageAvg
  const measure =
    team.damageP90 != null ? 'P90' : team.damageP75 != null ? 'P75' : 'Average'
  return (
    <section className="min-w-0 rounded-lg border border-(--card-border) bg-[color-mix(in_srgb,var(--primary)_5%,transparent)] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h3 className="text-sm font-semibold text-primary-wh40k">Meta Atlas</h3>
        {benchmark != null && (
          <span
            title={formatNumber(benchmark)}
            className="text-sm font-bold tabular-nums text-primary-wh40k"
          >
            {formatDamage(benchmark)}{' '}
            <span className="text-xs font-medium text-secondary-wh40k">
              {measure}
            </span>
          </span>
        )}
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2">
        <MetaTeamBadge team={team} />
        <MiniTeam units={team.units} compact />
        {team.attackCount != null && (
          <span className="text-xs tabular-nums text-secondary-wh40k">
            {formatNumber(team.attackCount)}{' '}
            {team.attackCount === 1 ? 'attack' : 'attacks'}
          </span>
        )}
      </div>
    </section>
  )
}

export function EncounterCommandRow({
  encounter,
  children,
  actions,
  ops,
  summary,
  sectionId,
  lap,
  separateWindow
}: {
  encounter: SeasonalEncounterData
  children?: ReactNode
  actions?: ReactNode
  ops?: ReactNode
  summary?: ReactNode
  sectionId: string
  lap: (index: number) => number
  separateWindow: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const editorId = useId()
  const hasBenchmark = !!encounter.metaAtlasTopTeam?.units.length
  return (
    <section
      id={sectionId}
      tabIndex={-1}
      aria-label={encounter.bossName}
      className="@container/guide min-w-0 scroll-mt-32 rounded-xl border border-(--card-border) bg-(--card-bg) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
    >
      <div className="flex min-w-0 flex-col justify-between gap-2 p-(--kit-pad) @xl/guide:flex-row @xl/guide:items-center">
        <EncounterTitle encounter={encounter}>{children}</EncounterTitle>
        {actions && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {actions}
          </div>
        )}
      </div>
      {(summary || ops) && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-y border-(--card-border) px-(--kit-pad) py-1.5">
          {summary}
          {ops && (
            <button
              type="button"
              aria-controls={editorId}
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) aria-expanded:border-(--primary)"
            >
              <Settings2 className="size-4" aria-hidden />
              {expanded ? 'Hide instructions' : 'Edit instructions'}
              <span className="sr-only"> for {encounter.bossName}</span>
              <ChevronDown
                aria-hidden
                className={clsx('size-4', expanded && 'rotate-180')}
              />
            </button>
          )}
        </div>
      )}
      {ops && (
        <div
          hidden={!expanded}
          id={editorId}
          className="px-(--kit-pad) pt-(--kit-pad)"
        >
          {ops}
        </div>
      )}
      <div className="min-w-0 space-y-2 p-(--kit-pad)">
        <div className="grid min-w-0 grid-cols-[minmax(0,46%)_minmax(0,1fr)] items-center gap-(--kit-gap) @lg/guide:grid-cols-[min(42%,17rem)_minmax(0,1fr)] @lg/guide:gap-x-5">
          <div
            className={clsx('min-w-0', hasBenchmark && '@lg/guide:row-span-2')}
          >
            <PlaybookMap
              url={encounter.mapImageUrl}
              boardId={encounter.boardId}
              label={encounter.boardLabel}
              boss={encounter.bossName}
            />
          </div>
          <MetricsStrip encounter={encounter} lap={lap} />
          {hasBenchmark && (
            <div className="col-span-2 min-w-0 @lg/guide:col-span-1">
              <EncounterBenchmark encounter={encounter} />
            </div>
          )}
        </div>
        <EncounterReplays
          encounter={encounter}
          separateWindow={separateWindow}
        />
      </div>
    </section>
  )
}

export function PingModeToggle({
  value,
  disabled,
  onChange
}: {
  value: PingMode
  disabled: boolean
  onChange: (value: PingMode) => void
}) {
  const options: Array<{ value: PingMode; label: string }> = [
    { value: 'combined', label: 'Combined ping' },
    { value: 'per_side', label: 'Per-side ping' },
    { value: 'skip_all', label: 'Skip all sides' }
  ]

  return (
    <SegmentedToggle
      options={options}
      value={value}
      disabled={disabled}
      onChange={onChange}
      label="Prime ping mode"
      className="grid w-full grid-cols-3 [&>button]:min-h-11 [&>button]:px-1"
    />
  )
}

export function MessageIncludePicker({
  settings,
  links,
  disabled,
  onToggle,
  onCustomLinkChange
}: {
  settings: EncounterMessageState
  links: EncounterLinkTargets
  disabled: boolean
  onToggle: (option: MessageIncludeOption) => void
  onCustomLinkChange: (patch: Partial<EncounterMessageState>) => void
}) {
  const optionAvailable = (option: MessageIncludeOption) => {
    if (option === 'wiki') return links.wiki !== null
    if (option === 'tacticusTable') return links.tacticusTable !== null
    return true
  }
  const customSelected = settings.include.includes('customLink')
  const atCustomLinkCap = settings.customLinks.length >= MAX_CUSTOM_LINKS
  const patchCustomLinks = (next: EncounterMessageState) =>
    onCustomLinkChange({
      customLinks: next.customLinks,
      include: next.include
    })
  const inputClass =
    'min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-2 text-base text-primary-wh40k placeholder:text-secondary-wh40k aria-invalid:border-(--danger) sm:text-sm'

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-primary-wh40k">
        Links in Herald message
      </h3>
      <p className="text-xs text-secondary-wh40k">
        Notes are included automatically. Use the notes editor to change or
        remove them.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {MESSAGE_INCLUDE_OPTIONS.map(({ value, label, Icon }) => {
          const active = settings.include.includes(value)
          const available = optionAvailable(value)
          return (
            <button
              key={value}
              type="button"
              disabled={disabled || !available}
              aria-pressed={active}
              onClick={() => onToggle(value)}
              className={clsx(
                'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50',
                active
                  ? 'border-[color-mix(in_srgb,var(--accent)_50%,var(--card-border))] bg-(--card-bg) text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'
                  : 'border-(--card-border) bg-(--surface-well) text-secondary-wh40k enabled:hover:bg-(--hover-bg) enabled:hover:text-primary-wh40k'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          )
        })}
      </div>
      {customSelected && (
        <div className="space-y-2">
          {settings.customLinks.map((link, index) => (
            <div
              key={link.clientKey}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(100px,0.35fr)_minmax(0,1fr)_auto]"
            >
              <input
                value={link.label}
                maxLength={120}
                disabled={disabled}
                onChange={(event) =>
                  patchCustomLinks(
                    updateCustomLink(settings, link.clientKey, {
                      label: event.target.value
                    })
                  )
                }
                className={inputClass + ' max-sm:col-span-2'}
                placeholder="Label (optional)"
                aria-label={`Custom link ${index + 1} label`}
              />
              <input
                value={link.url}
                maxLength={500}
                inputMode="url"
                type="url"
                aria-invalid={!isValidHttpUrl(link.url.trim()) || undefined}
                disabled={disabled}
                onChange={(event) =>
                  patchCustomLinks(
                    updateCustomLink(settings, link.clientKey, {
                      url: event.target.value
                    })
                  )
                }
                className={inputClass}
                placeholder="https://..."
                aria-label={`Custom link ${index + 1} URL`}
              />
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  patchCustomLinks(removeCustomLink(settings, link.clientKey))
                }
                aria-label={`Remove custom link ${index + 1}`}
                className="inline-grid size-11 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k hover:bg-(--hover-bg)"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              {!isValidHttpUrl(link.url.trim()) && (
                <p className="col-span-full text-xs text-secondary-wh40k">
                  Enter a complete http or https URL, or remove this link.
                </p>
              )}
            </div>
          ))}
          <button
            type="button"
            disabled={disabled || atCustomLinkCap}
            onClick={() => patchCustomLinks(addCustomLink(settings))}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {atCustomLinkCap ? `Max ${MAX_CUSTOM_LINKS} links` : 'Add link'}
          </button>
        </div>
      )}
    </div>
  )
}
