'use client'

import { useEffect, useRef } from 'react'
import { RefreshCw, Route } from 'lucide-react'
import { Button, Chip, Panel } from '@tacticus/ui-kit'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import type { ProgressionConfig } from '@/app/lib/boss-assignments/progression-config-shared'
import { AdminHeader } from '../AdminHeader'
import { StageSequence } from './StageSequence'
import { useRaidOverrides, type Override } from './useRaidOverrides'

interface Props {
  season?: number
  baseline?: ProgressionConfig | null
  assumed?: boolean
  invalidSeasonRule?: boolean
}

function SeasonPath({ baseline, season, assumed, invalidSeasonRule }: Props) {
  return (
    <Panel
      headingLevel={2}
      title={season ? 'Season ' + season : 'Season progression'}
      variant="raised"
      meta={
        baseline
          ? 'Season default' +
            (baseline.gameVersion
              ? ' · Game version ' + baseline.gameVersion
              : '')
          : undefined
      }
      actions={
        baseline ? (
          <Chip className="text-xs" tone="accent">
            Repeats from {baseline.loopStartStage}
          </Chip>
        ) : undefined
      }
    >
      {baseline ? (
        <div className="space-y-3">
          <StageSequence rule={baseline} />
          {assumed && (
            <p className="text-sm text-secondary-wh40k">
              The recorded lineup is missing part of its loop rule. The planner
              uses the historical default for the missing value.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          {!season
            ? 'We could not determine the season. Choose one in the season selector.'
            : invalidSeasonRule
              ? 'We could not read the stage sequence for this season.'
              : 'No recorded stage sequence for this season.'}
        </p>
      )}
    </Panel>
  )
}

function GuildOverride({
  row,
  busy,
  onSelect
}: {
  row: Override
  busy: boolean
  onSelect: () => void
}) {
  const action = row.active ? 'Deactivate' : 'Activate'
  const title = row.guild
    ? row.version + ' · ' + row.guild
    : 'Guild name unavailable'
  return (
    <Panel
      as="article"
      headingLevel={3}
      title={<span className="wrap-anywhere">{title}</span>}
      meta={row.rule ? 'Repeats from ' + row.rule.loopStartStage : undefined}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Chip className="text-xs" tone={row.active ? 'good' : 'neutral'}>
            {row.active ? 'Active' : 'Inactive'}
          </Chip>
          {row.guild && (row.rule || row.active) && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              disabled={busy}
              aria-label={action + ' ' + row.version + ' for ' + row.guild}
              onClick={onSelect}
            >
              {action}
            </Button>
          )}
        </div>
      }
    >
      {!row.guild && (
        <p className="mb-3 text-sm text-secondary-wh40k">
          Refresh to identify this guild before making a change.
        </p>
      )}
      {row.rule ? (
        <StageSequence rule={row.rule} />
      ) : (
        <InlineAlert
          tone="warning"
          role="alert"
          className="text-sm!"
          title="Invalid stage sequence"
        >
          Check the first pass and the loop before using this version.
        </InlineAlert>
      )}
    </Panel>
  )
}

function impact(selected: Override, current: Override | undefined) {
  if (selected.active)
    return (
      'This removes the override for ' +
      selected.guild +
      ' across all seasons. The planner will use the recorded stages for each season where available.'
    )
  const previous = current ? ' It will replace ' + current.version + '.' : ''
  return (
    'This sets ' +
    selected.version +
    ' for ' +
    selected.guild +
    ' across all seasons.' +
    previous +
    (selected.rule ? ' Repeats from ' + selected.rule.loopStartStage + '.' : '')
  )
}

export function RaidConfigPanel(props: Props) {
  const {
    rows,
    pending,
    selection,
    setSelection,
    notice,
    failure,
    confirm,
    refresh
  } = useRaidOverrides()
  const outcome = useRef<HTMLDivElement>(null)
  const submitted = useRef(false)
  useEffect(() => {
    if (selection || !submitted.current || !outcome.current) return
    submitted.current = false
    outcome.current.focus({ preventScroll: true })
    outcome.current.scrollIntoView?.({ block: 'nearest' })
  }, [selection, notice, failure])
  const previous = selection
    ? rows.find((row) => row.scope === selection.scope && row.active)
    : undefined
  const refreshing = pending === 'refresh'
  return (
    <div className="mx-auto max-w-5xl space-y-(--kit-gap) text-primary-wh40k">
      <AdminHeader
        title="Guild Raid Progression Overrides"
        description="Compare a season with custom stage sequences. An active guild override applies to all seasons."
        actions={
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-2 text-sm"
            aria-busy={refreshing}
            aria-disabled={pending !== null}
            onClick={() => {
              if (!pending) void refresh()
            }}
          >
            <RefreshCw
              className={
                'size-4 ' + (refreshing ? 'motion-safe:animate-spin' : '')
              }
              aria-hidden="true"
            />
            Refresh
          </Button>
        }
      />
      <SeasonPath {...props} />
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <h2 className="text-lg font-bold">Guild overrides</h2>
        {!refreshing && !failure && rows.length > 0 && (
          <span className="text-sm text-secondary-wh40k tabular-nums">
            {rows.filter((row) => row.active).length} active · {rows.length}{' '}
            total
          </span>
        )}
      </div>
      {refreshing && (
        <p role="status" className="text-sm text-secondary-wh40k">
          Checking guild overrides…
        </p>
      )}
      {(failure || notice) && (
        <div
          ref={outcome}
          tabIndex={-1}
          className="scroll-mt-20 scroll-mb-24 rounded-md"
        >
          {failure && (
            <InlineAlert className="text-sm!" tone="warning" role="alert">
              {failure}
            </InlineAlert>
          )}
          {notice && (
            <InlineAlert
              className="text-sm!"
              tone={notice.kind}
              role={notice.kind === 'warning' ? 'alert' : 'status'}
            >
              {notice.message}
            </InlineAlert>
          )}
        </div>
      )}
      {!failure && !refreshing && rows.length === 0 && (
        <Panel as="div">
          <div className="flex items-start gap-3">
            <Route
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-(--accent)"
            />
            <div>
              <p className="text-sm font-semibold">
                No guild-specific overrides configured.
              </p>
              <p className="mt-1 text-sm text-secondary-wh40k">
                Guilds follow each season’s recorded stages when available.
              </p>
            </div>
          </div>
        </Panel>
      )}
      {rows.map((row) => (
        <GuildOverride
          key={row.id}
          row={row}
          busy={pending !== null}
          onSelect={() => setSelection(row)}
        />
      ))}
      {selection && (
        <ConfirmDialog
          open
          title={
            selection.active
              ? 'Deactivate ' + selection.version + '?'
              : 'Activate ' + selection.version + '?'
          }
          description={impact(selection, previous)}
          tone="warning"
          confirmLabel={
            selection.active ? 'Deactivate override' : 'Activate override'
          }
          busy={pending === 'save'}
          busyLabel="Checking…"
          onCancel={() => setSelection(null)}
          onConfirm={() => {
            submitted.current = true
            void confirm()
          }}
        >
          {!selection.active && selection.rule && (
            <div className="[@media(max-height:560px)]:hidden">
              <StageSequence rule={selection.rule} />
            </div>
          )}
          {selection.active && props.baseline && (
            <div className="space-y-2 [@media(max-height:560px)]:hidden">
              <p className="text-sm font-medium">
                Season {props.season} after deactivation
              </p>
              <StageSequence rule={props.baseline} />
            </div>
          )}
        </ConfirmDialog>
      )}
    </div>
  )
}
