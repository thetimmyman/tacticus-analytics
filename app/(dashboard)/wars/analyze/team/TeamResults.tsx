'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button, Panel, Stat } from '@tacticus/ui-kit'
import { TeamComparison } from './TeamComparison'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type { TeamAnalysis, TeamRequest } from '@/app/lib/war/team-analysis'
import { useTeamAnalysis } from '../../_hooks/useTeamAnalysis'
import { lineupEntries } from '../../_components/war-shared'
import { rate } from '../../_components/combinations'
import { LineupPortrait } from '../../_components/LineupPortrait'
import {
  lookupChoice,
  type TeamChoices
} from '../../_components/lineup-editor-model'

const digits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

function RecordSummary({
  data,
  compare
}: {
  data: TeamAnalysis
  compare: () => void
}) {
  const unknown = data.totalUsed - data.wins - data.losses
  return (
    <Panel
      title="Guild attacks"
      headingLevel={2}
      className="[&>div:first-child]:items-center [&>div:first-child]:justify-between [&>div:first-child>div:first-child]:basis-auto [&>div:first-child>div:last-child]:basis-auto"
      actions={
        <Button
          variant="outline"
          type="button"
          className="min-h-11 px-2 text-sm"
          onClick={compare}
        >
          Pin &amp; compare
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        <div className="relative mx-auto flex size-24 shrink-0 flex-col items-center justify-center sm:size-28">
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 size-full -rotate-90"
            aria-hidden
          >
            <circle
              fill="none"
              stroke="var(--card-border)"
              strokeWidth="8"
              cx="50"
              cy="50"
              r="44"
            />
            <circle
              fill="none"
              stroke="var(--accent)"
              strokeWidth="8"
              cx="50"
              cy="50"
              r="44"
              pathLength={100}
              strokeDasharray={data.winRate + ' 100'}
            />
          </svg>
          <span className="text-xl font-bold tabular-nums sm:text-2xl">
            {rate(data.winRate)}
          </span>
          <span className="text-xs text-secondary-wh40k">Win rate</span>
        </div>
        <div className="grid flex-1 basis-36 grid-cols-2 gap-x-2 gap-y-3 sm:basis-72 sm:grid-cols-4">
          <Stat
            label="Attacks"
            value={digits.format(data.totalUsed)}
            size="lg"
          />
          <Stat
            label="Avg score"
            value={data.avgScore == null ? '—' : digits.format(data.avgScore)}
            size="lg"
          />
          <Stat label="Wins" value={digits.format(data.wins)} size="lg" />
          <Stat label="Losses" value={digits.format(data.losses)} size="lg" />
        </div>
      </div>
      {unknown > 0 && (
        <p className="mt-2 text-xs text-secondary-wh40k">
          {unknown === 1
            ? 'One attack has'
            : digits.format(unknown) + ' attacks have'}{' '}
          no recorded result. Win rate counts wins across all attacks.
        </p>
      )}
      {data.avgScore == null && (
        <p className="mt-2 text-xs text-secondary-wh40k">
          Scores were not recorded.
        </p>
      )}
    </Panel>
  )
}

type Group = { uses: number; winRate: number }
function Figures({ entry }: { entry: Group }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(4rem,auto)_3.5rem] items-center justify-end gap-x-1 text-right text-xs tabular-nums">
      <span className="text-secondary-wh40k">
        {digits.format(entry.uses)} {entry.uses === 1 ? 'attack' : 'attacks'}
      </span>
      <span className="font-semibold text-sm">{rate(entry.winRate)}</span>
      <span className="col-span-2">
        <span className="sr-only"> win rate</span>
      </span>
    </div>
  )
}
function Breakdown({
  title,
  entries
}: {
  title: string
  entries: (Group & { label: string; id: string })[]
}) {
  return (
    <Panel title={title} headingLevel={2}>
      <ul className="space-y-3">
        {entries.map((row) => (
          <li key={row.id} className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-x-1">
              <span className="mr-auto min-w-0 text-sm font-medium wrap-anywhere">
                {row.label}
              </span>
              <Figures entry={row} />
            </div>
            <BarMeter
              value={row.winRate}
              size="xs"
              animate={false}
              ariaLabel={row.label + ' win rate'}
            />
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function Defenses({
  data,
  source
}: {
  data: TeamAnalysis
  source: TeamChoices
}) {
  const [expanded, show] = useState(false)
  const recorded = data.matchups.reduce((sum, entry) => sum + entry.uses, 0)
  if (!recorded) return null
  const visible = expanded ? data.matchups : data.matchups.slice(0, 4)
  return (
    <Panel
      title="Defending teams"
      headingLevel={2}
      meta={
        'Your guild’s win rate against each recorded lineup · ' +
        digits.format(recorded) +
        ' of ' +
        digits.format(data.totalUsed) +
        ' attacks'
      }
    >
      <ol className="divide-y divide-(--card-border)">
        {visible.map((item) => {
          const units = item.defenderTeam
            .split(',')
            .map((id) => lookupChoice(source, id))
          const names = units.map((u) => u.name || u.id).join(', ')
          return (
            <li
              key={item.defenderTeam}
              className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-0"
            >
              <div
                aria-hidden
                className="flex min-w-0 grow basis-32 gap-1 sm:grow-0 sm:basis-48"
              >
                {lineupEntries(units).map(({ unit, key }) => (
                  <div className="min-w-0 max-w-9 flex-1" key={key}>
                    <LineupPortrait details unit={unit} />
                  </div>
                ))}
              </div>
              <span className="order-last basis-full text-xs text-secondary-wh40k wrap-anywhere sm:order-none sm:flex-1 sm:basis-24 sm:text-sm sm:text-primary-wh40k">
                {names}
              </span>
              <Figures entry={item} />
            </li>
          )
        })}
      </ol>
      {data.matchups.length > 4 && (
        <Button
          variant="outline"
          type="button"
          className="mt-2 min-h-11 w-full text-sm"
          aria-expanded={expanded}
          onClick={() => show(!expanded)}
        >
          {expanded
            ? 'Show fewer teams'
            : 'Show all ' + data.matchups.length + ' teams'}
        </Button>
      )}
    </Panel>
  )
}

export function TeamResults({
  guildCode,
  request,
  source,
  lineupHref,
  pinned,
  compare,
  swap
}: {
  pinned?: string[]
  compare: () => void
  swap: () => void
  guildCode: string
  request: TeamRequest
  source: TeamChoices
  lineupHref: string
}) {
  const { data, isPending, isError, refetch, isFetching } = useTeamAnalysis(
    guildCode,
    request
  )
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      {isPending && (
        <Panel>
          <p role="status" className="text-sm">
            Checking guild attacks…
          </p>
          <div
            className="mt-3 h-20 rounded-lg bg-(--hover-bg) motion-safe:animate-pulse"
            aria-hidden
          />
        </Panel>
      )}
      {isError && (
        <Panel>
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 text-sm"
          >
            <p>
              {data
                ? 'Could not refresh. Showing the last report for this team.'
                : 'Could not load guild attacks. Your five heroes are still selected.'}
            </p>
            <Button
              type="button"
              variant="outline"
              loading={isFetching}
              loadingText="Retrying…"
              className="min-h-11 text-sm"
              onClick={() => void refetch()}
            >
              Try again
            </Button>
          </div>
        </Panel>
      )}
      {data && pinned && (
        <TeamComparison
          pinned={pinned}
          selected={data}
          request={request}
          guildCode={guildCode}
          swap={swap}
          source={source}
        />
      )}
      {data &&
        (data.totalUsed === 0 ? (
          <Panel title="No attacks with this team" headingLevel={2}>
            <p className="text-sm text-secondary-wh40k">
              Your guild has no recorded attacks with these five heroes in this
              period. Try another season range or swap a hero.
            </p>
            <Link
              href={lineupHref}
              className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            >
              Find these heroes in global lineups
            </Link>
          </Panel>
        ) : (
          <>
            <p role="status" className="sr-only">
              {data.totalUsed} attacks, {rate(data.winRate)} win rate
            </p>
            {!pinned && <RecordSummary data={data} compare={compare} />}
            <div className="grid min-w-0 gap-(--kit-gap) sm:grid-cols-2">
              {data.zoneBreakdown.length > 0 && (
                <Breakdown
                  title="By zone"
                  entries={data.zoneBreakdown.map((entry) => ({
                    ...entry,
                    id: JSON.stringify(entry.zoneType),
                    label: zoneDisplayName(entry.zoneType)
                  }))}
                />
              )}
              {data.debuffBreakdown.length > 0 && (
                <Breakdown
                  title="By debuff level"
                  entries={data.debuffBreakdown.map((entry) => ({
                    ...entry,
                    id: JSON.stringify(entry.debuffLevel),
                    label:
                      entry.debuffLevel == null
                        ? 'Unknown level'
                        : 'Level ' + entry.debuffLevel
                  }))}
                />
              )}
            </div>
            <Defenses source={source} data={data} />
          </>
        ))}
    </div>
  )
}
