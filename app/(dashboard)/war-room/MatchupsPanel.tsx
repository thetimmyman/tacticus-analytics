'use client'
import { useId, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Button, Panel, Stat } from '@tacticus/ui-kit'
import { AttackResults, DefenseByLevel, Status } from './MatchupTables'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { matchupUrl } from './matchups/comparison'
import { getRankName } from '@/app/lib/tacticus/ranks'
import {
  battlefieldLevels,
  defenceHoldRate,
  defenceTypes,
  formatCount,
  levelHolds,
  rankAttacksAgainst,
  teamTypeOf,
  type MetaInsightsSnapshot
} from '@/app/lib/war/meta-insights/meta-insights'
import { statusOf, matchesTeam } from './team-status'
import { Formation, TeamActions, type TeamRoster } from './TeamDisplay'
import { REPORT_FLOOR, recorded, sampleText, percent } from './snapshot-text'
import type { MetaTeam, TeamReadiness } from './types'

interface Props extends Partial<TeamRoster> {
  snapshot: MetaInsightsSnapshot
  offense: MetaTeam[]
  defense: MetaTeam[]
  readinessById: Map<string, TeamReadiness>
  usedByUnit: Map<string, number>
  rank?: number
  initialDefense?: string
}
const input =
  'min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm'

export default function MatchupsPanel(props: Props) {
  const {
    snapshot,
    offense,
    defense,
    readinessById,
    usedByUnit,
    catalog,
    raidSeason,
    rank = 9
  } = props
  const types = useMemo(() => defenceTypes(snapshot), [snapshot])
  const [selection, select] = useState(props.initialDefense ?? '')
  const [text, search] = useState('')
  const [readyOnly, restrict] = useState(false)
  const [inspected, inspect] = useState<string>()
  const title = useId()
  const enemy = types.includes(selection) ? selection : (types[0] ?? '')
  const ranked = useMemo(
    () =>
      rankAttacksAgainst(offense, enemy, snapshot).map((row) => ({
        ...row,
        status: statusOf(row.team, readinessById.get(row.team.id), usedByUnit)
      })),
    [offense, enemy, snapshot, readinessById, usedByUnit]
  )
  const hold = enemy ? defenceHoldRate(enemy, snapshot) : null
  const levels = battlefieldLevels(snapshot)
  const defenders = defense.map((team) => {
    const teamType = teamTypeOf(team)
    return {
      team,
      teamType,
      levels: teamType ? levelHolds(teamType, snapshot) : {}
    }
  })
  const shown = ranked.filter(
    (row) =>
      (!readyOnly || row.status === 'ready') &&
      matchesTeam(row.team, text, catalog)
  )
  const detail = [...ranked, ...defenders].find(
    (row) => row.team.id === inspected
  )
  const gridHref = matchupUrl('grid', raidSeason, enemy)
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        <h2 className="text-base font-semibold">Team matchups</h2>
        <Link
          href={gridHref}
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold hover:underline"
        >
          Matchup grid
          <ArrowUpRight aria-hidden className="size-4" />
        </Link>
        <p className="col-span-2 text-xs tabular-nums text-secondary-wh40k">
          {recorded(snapshot)}
        </p>
      </div>
      {!!types.length && (
        <Panel>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <label className="min-w-0 flex-1 basis-52 text-sm font-medium">
              Enemy defense
              <select
                aria-label="Enemy defense"
                className={input + ' mt-1 block w-full'}
                value={enemy}
                onChange={(e) => select(e.target.value)}
              >
                {types.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            {hold && (
              <div
                className="flex flex-1 basis-60 items-center justify-between gap-2"
                aria-live="polite"
              >
                <Stat size="lg" label="Hold rate" value={percent(hold.rate)} />
                <Stat
                  size="lg"
                  label="Battles"
                  value={formatCount(hold.battles)}
                />
                <Stat
                  size="lg"
                  label="Ready teams"
                  value={
                    ranked.filter((r) => r.status === 'ready').length +
                    ' / ' +
                    ranked.length
                  }
                />
              </div>
            )}
          </div>
        </Panel>
      )}
      {!types.length ? (
        <Panel>
          <p className="text-sm" role="status">
            No defense types have enough recorded attacks to compare yet.
          </p>
        </Panel>
      ) : !offense.length ? (
        <Panel>
          <h3 className="text-sm font-semibold">No offense teams</h3>
          <p className="text-sm text-secondary-wh40k">
            Compare team types in the matchup grid or add a shared offense team.
          </p>
        </Panel>
      ) : (
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <input
              type="search"
              className={input + ' w-36 flex-1 basis-40'}
              aria-label="Search offense teams"
              value={text}
              placeholder="Team or hero"
              onChange={(e) => search(e.target.value)}
            />
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm has-focus-visible:outline-2 has-focus-visible:outline-(--primary)">
              <input
                className="size-6 cursor-pointer accent-(--accent)"
                type="checkbox"
                checked={readyOnly}
                onChange={(e) => restrict(e.target.checked)}
              />
              Ready only
            </label>
            {(readyOnly || text) && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 px-2 text-sm"
                onClick={() => {
                  search('')
                  restrict(false)
                }}
              >
                Reset
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <h3 className="text-sm font-semibold" aria-live="polite">
              Attacks against {enemy} · {shown.length}
            </h3>
            <p className="text-xs text-secondary-wh40k">
              Minimum rank {getRankName(rank)} · Rates by team type,{' '}
              {REPORT_FLOOR}+ battles
            </p>
          </div>
          <AttackResults shown={shown} inspect={inspect} />
        </>
      )}
      <DefenseByLevel defenders={defenders} levels={levels} inspect={inspect} />
      <p className="text-xs text-secondary-wh40k">
        These rates describe recorded battles between team types. Individual
        lineups, ranks and zone bonuses vary.
      </p>
      {detail && (
        <ModalShell
          contentClassName="bg-(--dropdown-bg-solid)!"
          titleId={title}
          size="md"
          onClose={() => inspect(undefined)}
        >
          <div>
            <h3 id={title} className="text-lg font-semibold wrap-anywhere">
              {detail.team.name}
            </h3>
            <p className="text-sm text-secondary-wh40k">
              {detail.team.side === 'defense' ? 'Defense' : 'Offense'} ·{' '}
              {detail.teamType ?? 'Unclassified'}
            </p>
          </div>
          {'status' in detail && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Status value={detail.status} />
              <span className="text-sm">
                {detail.matchup
                  ? percent(detail.matchup.rate) +
                    ' clear vs ' +
                    enemy +
                    ' · ' +
                    sampleText(detail.matchup)
                  : 'No data against ' + enemy}
              </span>
            </div>
          )}
          <Formation
            team={detail.team}
            readiness={readinessById.get(detail.team.id)}
            info={{
              catalog,
              usedByUnit,
              minRankIndex: rank,
              getHeroById: props.getHeroById ?? (() => undefined),
              rosterStatus: props.rosterStatus ?? 'loading'
            }}
          />
          {detail.team.use_against && (
            <p className="text-sm wrap-anywhere">
              Use against {detail.team.use_against}
            </p>
          )}
          {detail.team.notes && (
            <p className="whitespace-pre-wrap text-sm wrap-anywhere">
              {detail.team.notes}
            </p>
          )}
          <TeamActions
            team={detail.team}
            info={{ catalog, canEdit: false, raidSeason }}
          />
        </ModalShell>
      )}
    </div>
  )
}
