'use client'
import { Button, Panel } from '@tacticus/ui-kit'
import { ArrowLeftRight } from 'lucide-react'
import type { TeamAnalysis, TeamRequest } from '@/app/lib/war/team-analysis'
import { useTeamAnalysis } from '../../_hooks/useTeamAnalysis'
import { TeamRecords } from '../../_components/TeamRecords'
import { rate } from '../../_components/combinations'
import { LineupPortrait } from '../../_components/LineupPortrait'
import {
  lookupChoice,
  type TeamChoices
} from '../../_components/lineup-editor-model'

const digits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
function record(data: TeamAnalysis) {
  const unknown = data.totalUsed - data.wins - data.losses
  return {
    'Win rate': data.totalUsed ? rate(data.winRate) : '—',
    Attacks: digits.format(data.totalUsed),
    Wins: digits.format(data.wins),
    Losses: digits.format(data.losses),
    Unknown: digits.format(unknown),
    'Avg score':
      !data.totalUsed || data.avgScore == null
        ? '—'
        : digits.format(data.avgScore)
  }
}
function comparison(left: TeamAnalysis, right: TeamAnalysis) {
  const a = record(left),
    b = record(right)
  const fields = Object.keys(a) as (keyof typeof a)[]
  return fields
    .filter((k) => k !== 'Unknown' || a[k] !== '0' || b[k] !== '0')
    .map((k) => ({ name: k, a: a[k], b: b[k] }))
}

function rateGap(pinned: TeamAnalysis, selected: TeamAnalysis) {
  if (!pinned.totalUsed || !selected.totalUsed)
    return 'Both teams need at least one attack to compare win rates.'
  const change = Math.round((selected.winRate - pinned.winRate) * 10) / 10
  if (!change) return 'Both teams have the same recorded win rate.'
  return (
    'The selected team’s win rate is ' +
    digits.format(Math.abs(change)) +
    ' percentage ' +
    (Math.abs(change) === 1 ? 'point ' : 'points ') +
    (change > 0 ? 'higher.' : 'lower.')
  )
}

function Changes({
  title,
  team,
  other,
  source
}: {
  title: string
  team: string[]
  other: string[]
  source: TeamChoices
}) {
  return (
    <div className="min-w-0">
      <h3 className="text-xs text-secondary-wh40k">{title}</h3>
      <ul className="mt-1 grid gap-1.5 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]">
        {team
          .filter((id) => !other.includes(id))
          .map((id) => {
            const hero = lookupChoice(source, id)
            return (
              <li key={id} className="flex min-w-0 items-center gap-1.5">
                <span className="w-8 shrink-0">
                  <LineupPortrait unit={hero} details />
                </span>
                <span className="text-xs font-medium wrap-anywhere sm:text-sm">
                  {hero.name || id}
                </span>
              </li>
            )
          })}
      </ul>
    </div>
  )
}

export function TeamComparison({
  selected,
  pinned,
  request,
  guildCode,
  swap,
  source
}: {
  selected: TeamAnalysis
  pinned: string[]
  request: TeamRequest
  guildCode: string
  swap: () => void
  source: TeamChoices
}) {
  const { data, isPending, isError, refetch, isFetching } = useTeamAnalysis(
    guildCode,
    { ...request, heroKeys: pinned }
  )
  return (
    <Panel
      title="Team comparison"
      headingLevel={2}
      className="[&>div:first-child]:items-center [&>div:first-child>div:first-child]:basis-auto [&>div:first-child>div:last-child]:basis-auto"
      actions={
        <Button
          type="button"
          variant="outline"
          onClick={swap}
          className="min-h-11 gap-1 px-2 text-sm"
        >
          <ArrowLeftRight aria-hidden className="size-4" />
          Swap teams
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Changes
          title="Pinned only"
          team={pinned}
          other={request.heroKeys}
          source={source}
        />
        <Changes
          title="Selected only"
          team={request.heroKeys}
          other={pinned}
          source={source}
        />
      </div>
      {isPending && (
        <p role="status" className="mt-2 text-sm">
          Checking the pinned team…
        </p>
      )}
      {isError && (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center justify-between gap-1 text-sm"
        >
          <p>
            {data
              ? 'Could not refresh the pinned team. Showing its last results.'
              : 'Could not load the pinned team.'}
          </p>
          <Button
            type="button"
            variant="outline"
            loading={isFetching}
            loadingText="Retrying…"
            className="min-h-11 text-sm"
            onClick={() => void refetch()}
          >
            Retry pinned team
          </Button>
        </div>
      )}
      {data && (
        <div className="mt-2">
          <TeamRecords rows={comparison(data, selected)} />
          <p className="mt-2 text-sm font-medium" role="status">
            {rateGap(data, selected)}
          </p>
          <p className="mt-1 text-xs text-secondary-wh40k">
            Compare attack counts and opponents, too. Details below follow the
            selected team.
          </p>
        </div>
      )}
    </Panel>
  )
}
