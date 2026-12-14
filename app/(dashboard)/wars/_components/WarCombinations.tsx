'use client'

import { useMemo, useRef, useState } from 'react'
import { analysisHref } from '@/app/lib/war/team-analysis'
import { useSearchParams } from 'next/navigation'
import { Button, Panel } from '@tacticus/ui-kit'
import { Pin, X } from 'lucide-react'
import { LineupsSubnav } from '../lineups/_components/LineupsSubnav'
import { useWarCombinations } from '../_hooks/useWarCombinations'
import SideTogglePills from './SideTogglePills'
import { CombinationControls } from './CombinationControls'
import { CombinationList } from './CombinationList'
import { CompareCombinations } from './CompareCombinations'
import {
  defaultChoice,
  readChoice,
  reportLimit,
  selectTeams,
  teamHref,
  type Choice,
  type Side,
  type Team
} from './combinations'

const step = 12
type Props = { side: Side; size: 3 | 5 }

export default function WarCombinations({ side, size }: Props) {
  const params = useSearchParams()
  const initial = readChoice(params, size)
  return (
    <Report
      key={side + JSON.stringify(initial)}
      side={side}
      size={size}
      initial={initial}
      raidSeason={params.get('season')}
    />
  )
}

function Report({
  side,
  size,
  initial,
  raidSeason
}: Props & { initial: Choice; raidSeason: string | null }) {
  const [choice, select] = useState(initial)
  const [limit, show] = useState(step)
  const [pinned, pin] = useState<string>()
  const [selected, view] = useState<{ id: string; compare: boolean }>()
  const { teams, filters, pending, failed, retry, refreshing } =
    useWarCombinations(side, choice)
  const matches = useMemo(
    () => selectTeams(teams ?? [], choice),
    [teams, choice]
  )
  const reference = teams?.find((row) => row.id === pinned)
  const active = teams?.find((row) => row.id === selected?.id)
  const search = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  function update(patch: Partial<Choice>) {
    const next = { ...choice, ...patch }
    if (
      next.season !== choice.season ||
      next.level !== choice.level ||
      next.size !== choice.size
    ) {
      pin(undefined)
      view(undefined)
    }
    show(step)
    select(next)
  }
  function compare(row: Team) {
    if (!reference || reference.id === row.id)
      pin(reference ? undefined : row.id)
    else view({ id: row.id, compare: true })
  }
  function reset() {
    update(defaultChoice(size))
  }
  const remaining = matches.length - limit
  const period =
    (choice.season ? 'Season ' + choice.season : 'Last 4 seasons') +
    ' · ' +
    (choice.level ? 'Tier ' + choice.level : 'All tiers')
  const source =
    choice.size === 2
      ? 'Global · Tracked battles'
      : 'Global · Tracked battles and community archive'
  const group =
    choice.size === 5 ? 'lineups' : choice.size === 3 ? 'trios' : 'pairs'
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      {size === 5 ? (
        <LineupsSubnav choice={choice} />
      ) : (
        <SideTogglePills
          basePath="/wars/cores"
          season={raidSeason}
          choice={choice}
          active={side}
        />
      )}
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-secondary-wh40k sm:text-sm">
        <span>{source}</span>
        <span>{period}</span>
      </div>
      <CombinationControls
        inputRef={search}
        choice={choice}
        filters={filters}
        side={side}
        update={update}
        reset={reset}
      />
      {failed && (
        <Panel>
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <p className="text-sm">
              {teams
                ? 'Could not refresh. Showing the last results for this selection.'
                : 'Could not load these teams. Your filters are still set.'}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              loading={refreshing}
              loadingText="Retrying…"
              onClick={retry}
            >
              Try again
            </Button>
          </div>
        </Panel>
      )}
      {pending && (
        <div role="status">
          <p className="mb-2 text-sm text-secondary-wh40k">Loading {group}…</p>
          <div
            aria-hidden
            className="grid grid-cols-1 gap-(--kit-gap) sm:grid-cols-2 xl:grid-cols-3"
          >
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-56 rounded-xl border border-(--card-border) bg-(--card-bg) motion-safe:animate-pulse"
              />
            ))}
          </div>
        </div>
      )}
      {teams && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm">
            <p role="status" className="font-semibold tabular-nums">
              {matches.length > limit ? 'Showing ' + limit + ' of ' : ''}
              {matches.length}{' '}
              {matches.length === 1
                ? size === 5
                  ? 'lineup'
                  : choice.size === 3
                    ? 'trio'
                    : 'pair'
                : group}
            </p>
            <p className="text-xs text-secondary-wh40k">
              {teams.length >= reportLimit
                ? 'Filters apply to the ' +
                  reportLimit +
                  ' most used ' +
                  group +
                  '.'
                : choice.size === 5
                  ? 'Five heroes in any order.'
                  : 'Open a group to see its flex options.'}
            </p>
          </div>
          {reference && (
            <Panel>
              <div className="flex flex-wrap items-center gap-2">
                <Pin aria-hidden className="size-4 shrink-0" />
                <div
                  role="status"
                  className="min-w-0 flex-1 basis-40 wrap-anywhere text-sm"
                >
                  <strong>Pinned</strong> ·{' '}
                  {reference.units.map((u) => u.name).join(', ')}
                  <p className="text-xs text-secondary-wh40k">
                    Choose Compare on another team.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  type="button"
                  className="min-h-11 min-w-11 px-2!"
                  aria-label="Remove reference"
                  onClick={() => pin(undefined)}
                >
                  <X className="size-4" aria-hidden />
                </Button>
              </div>
            </Panel>
          )}
          {matches.length ? (
            <div ref={grid}>
              <CombinationList
                teams={matches.slice(0, limit)}
                canCompare={teams.length > 1}
                side={side}
                reference={reference}
                compare={compare}
                open={(team) => view({ id: team.id, compare: false })}
              />
              {remaining > 0 && (
                <div className="mt-3 text-center">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full text-sm sm:w-auto"
                    onClick={() => {
                      show(limit + step)
                      requestAnimationFrame(() =>
                        grid.current
                          ?.querySelectorAll<HTMLButtonElement>(
                            'article button:first-child'
                          )
                          [limit]?.focus()
                      )
                    }}
                  >
                    Show {Math.min(step, remaining)} more
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <Panel>
              <div className="py-3 text-center">
                <h2 className="font-semibold">
                  {teams.length ? 'No matching teams' : 'No teams recorded'}
                </h2>
                <p className="mt-1 text-sm text-secondary-wh40k">
                  {teams.length
                    ? 'Try a shorter hero name or lower the minimum uses.'
                    : 'Try a different war season or battlefield tier.'}
                </p>
              </div>
            </Panel>
          )}
          {active && (
            <CompareCombinations
              side={side}
              period={period}
              analyze={
                side === 'offense'
                  ? analysisHref(
                      active.units.map((unit) => unit.id),
                      raidSeason
                    )
                  : undefined
              }
              fullLineups={teamHref('/wars/lineups/' + side, raidSeason, {
                ...choice,
                size: 5,
                min: 1,
                sort: 'uses',
                search: active.units.map((u) => u.name).join(', ')
              })}
              find={(names) => {
                view(undefined)
                update({ search: names })
                requestAnimationFrame(() => search.current?.focus())
              }}
              team={active}
              reference={selected?.compare ? reference : undefined}
              close={() => view(undefined)}
              pin={
                !reference && teams.length > 1
                  ? () => {
                      pin(active.id)
                      view(undefined)
                    }
                  : undefined
              }
            />
          )}
        </>
      )}
    </div>
  )
}
