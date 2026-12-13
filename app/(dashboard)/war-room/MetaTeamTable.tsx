'use client'
import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, ChevronDown, Pencil, Trash } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  SegmentedToggle,
  Panel,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { getRankName, RANK_OPTIONS } from '@/app/lib/tacticus/ranks'
import { analysisHref } from '@/app/lib/war/team-analysis'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import type { HeroCatalog } from '@/app/lib/catalogs'
import type { RosterHero } from '@/app/lib/hooks/shared/types'
import { RankIcon } from '@/app/(dashboard)/roster/components/RankIcon'
import HeroCard from './HeroCard'
import MowHint from './MowHint'
import type { MetaInsightsSnapshot } from '@/app/lib/war/meta-insights/meta-insights'

import {
  matchesTeam,
  sharedRows,
  teamStates,
  type TeamRow
} from './team-status'
import type { MetaTeam, TeamReadiness, TeamStatus, WarSide } from './types'

interface MetaTeamTableProps {
  side?: WarSide
  counts?: Record<WarSide, number>
  onSide?: (value: WarSide) => void
  onMinRank?: (value: number) => void
  raidSeason?: string | null
  loading?: boolean
  teams: MetaTeam[]
  readinessById: Map<string, TeamReadiness>
  usedByUnit: Map<string, number>
  catalog: HeroCatalog | undefined
  canEdit: boolean
  onEdit: (team: MetaTeam) => void
  onDelete: (team: MetaTeam) => void
  getHeroById: (unitId: string) => RosterHero | undefined
  /** False for another guild's teams: readiness columns hide rather than default to "ready". */
  readinessAvailable?: boolean
  /** Lets cards say "unknown" vs "not owned". */
  rosterStatus: 'loading' | 'error' | 'ready'
  minRankIndex: number | null
  /** Live meta counts for MoW hints; null while loading or unavailable. */
  metaSnapshot?: MetaInsightsSnapshot | null
  /** Officers: swap a team's MoW to the suggested one. */
  onUseMow?: (team: MetaTeam, unitId: string) => Promise<void>
}

const input =
  'min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm'
function Readiness({ row }: { row: TeamRow }) {
  const state = teamStates[row.status]
  return (
    <Badge variant={state.variant} className="text-xs font-semibold">
      {state.label}
    </Badge>
  )
}

function Floor({ row }: { row: TeamRow }) {
  const index = row.readiness?.floor_rank_index
  if (index == null) return <span aria-label="No team floor">—</span>
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-x-1 text-xs tabular-nums">
      <RankIcon rank={index} size="sm" />
      <span>{getRankName(index)}</span>
    </span>
  )
}

function Instructions({ team }: { team: MetaTeam }) {
  if (!team.notes) return null
  return (
    <details className="group text-sm font-normal text-primary-wh40k">
      <summary
        aria-label={'Notes for ' + team.name}
        className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-md text-xs font-semibold hover:underline"
      >
        Notes{' '}
        <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
      </summary>
      <p className="mb-1 whitespace-pre-wrap text-sm text-secondary-wh40k wrap-anywhere">
        {team.notes}
      </p>
    </details>
  )
}

function Formation({ row, info }: { row: TeamRow; info: MetaTeamTableProps }) {
  const { team, readiness } = row
  const missing = new Set(readiness?.missing_units?.map((m) => m.unitId))
  const heroes = [
    ...team.heroes.filter((h) => h.role === 'core'),
    ...team.heroes.filter((h) => h.role === 'flex')
  ]
  const machines = team.heroes.filter((h) => h.role === 'mow')
  const cards = (items: MetaTeam['heroes']) => (
    <div
      className={
        'grid items-stretch justify-items-center gap-1 ' +
        (items.length === 6
          ? 'grid-cols-3 @min-[17.75rem]:grid-cols-6'
          : items.length === 5
            ? 'grid-cols-3 @min-[14.75rem]:grid-cols-5'
            : 'grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))]')
      }
    >
      {items.map((h) => (
        <HeroCard
          compact
          key={h.unitId}
          unitId={h.unitId}
          role={h.role}
          catalog={info.catalog}
          usedCount={info.usedByUnit.get(h.unitId) ?? 0}
          notReady={missing.has(h.unitId)}
          rosterHero={info.getHeroById(h.unitId)}
          rosterStatus={info.rosterStatus}
          floorRankIndex={info.minRankIndex}
        />
      ))}
    </div>
  )
  return (
    <div className="@container min-w-0 space-y-1">
      {cards([...heroes.slice(0, 5), ...machines])}
      {heroes.length > 5 && (
        <details className="group">
          <summary
            aria-label={
              'More heroes (' + (heroes.length - 5) + ') for ' + team.name
            }
            className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-md text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
          >
            More heroes ({heroes.length - 5}){' '}
            <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
          </summary>
          {cards(heroes.slice(5))}
        </details>
      )}
    </div>
  )
}

function TeamActions({
  team,
  info
}: {
  team: MetaTeam
  info: MetaTeamTableProps
}) {
  const link =
    team.side === 'offense' && info.readinessAvailable !== false
      ? analysisHref(
          team.heroes
            .filter((h) => h.role !== 'mow')
            .map(
              (h) =>
                resolveHeroPortrait(h.unitId, info.catalog).hero?.unitId ??
                h.unitId
            ),
          info.raidSeason ?? null
        )
      : undefined
  if (!link && !info.canEdit) return null
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {link && (
        <Link
          aria-label={'Analyze ' + team.name}
          href={link}
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-xs font-semibold text-primary-wh40k hover:underline"
        >
          Analyze <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      )}
      {info.canEdit && (
        <>
          <Button
            type="button"
            variant="ghost"
            className="size-11 p-0"
            aria-label={'Edit ' + team.name}
            title={'Edit ' + team.name}
            onClick={() => info.onEdit(team)}
          >
            <Pencil aria-hidden className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="size-11 p-0"
            aria-label={'Delete ' + team.name}
            title={'Delete ' + team.name}
            onClick={() => info.onDelete(team)}
          >
            <Trash aria-hidden className="size-4" />
          </Button>
        </>
      )}
    </div>
  )
}

function Advice({ row, info }: { row: TeamRow; info: MetaTeamTableProps }) {
  return (
    <MowHint
      team={row.team}
      snapshot={info.metaSnapshot ?? null}
      onUseMow={info.canEdit ? info.onUseMow : undefined}
    />
  )
}

function TeamCard({ row, info }: { row: TeamRow; info: MetaTeamTableProps }) {
  const { team } = row
  return (
    <div className="@container/card">
      <div className="grid min-w-0 items-center gap-x-4 gap-y-2 @min-[35rem]/card:grid-cols-[minmax(0,1fr)_minmax(18rem,1.5fr)] @min-[35rem]/card:[&>*]:col-start-1">
        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
          <h3 className="min-w-0 flex-1 basis-32 text-base font-semibold wrap-anywhere">
            {team.name}
          </h3>
          {info.readinessAvailable !== false && <Readiness row={row} />}
        </div>
        {team.use_against && (
          <p className="text-sm wrap-anywhere">
            <span className="text-secondary-wh40k">Use against </span>
            {team.use_against}
          </p>
        )}
        <div className="min-w-0 @min-[35rem]/card:col-start-2! @min-[35rem]/card:row-start-1 @min-[35rem]/card:row-end-6">
          <Formation row={row} info={info} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums text-secondary-wh40k">
          <span>Priority {team.priority ?? '—'}</span>
          {info.readinessAvailable !== false && (
            <span className="inline-flex items-center gap-1">
              Gear floor <Floor row={row} />
            </span>
          )}
        </div>
        <Advice row={row} info={info} />
        <div className="flex flex-wrap items-center justify-between gap-x-2 empty:hidden">
          <Instructions team={team} />
          <TeamActions team={team} info={info} />
        </div>
      </div>
    </div>
  )
}

function teamColumns(info: MetaTeamTableProps): DataTableColumn<TeamRow>[] {
  const fields: DataTableColumn<TeamRow>[] = [
    {
      key: 'team',
      header: 'Team',
      rowHeader: true,
      sortValue: (r) => r.team.name,
      headerClassName: 'w-[22%]',
      render: (row) => (
        <div className="min-w-0 font-normal">
          <h3 className="text-sm font-bold text-primary-wh40k wrap-anywhere">
            {row.team.name}
          </h3>
          <Advice row={row} info={info} />
          <Instructions team={row.team} />
          <TeamActions team={row.team} info={info} />
        </div>
      )
    },
    {
      key: 'heroes',
      header: 'Heroes',
      sortable: false,
      render: (row) => <Formation row={row} info={info} />
    },
    {
      key: 'useAgainst',
      header: 'Use against',
      headerClassName: 'w-[14%]',
      sortValue: (r) => r.team.use_against ?? '',
      render: (r) => (
        <div className="min-w-0 text-sm wrap-anywhere">
          {r.team.use_against || '—'}
        </div>
      )
    },
    {
      key: 'priority',
      header: 'Priority',
      headerClassName: 'w-20',
      sortValue: (r) => r.team.priority ?? Number.MAX_SAFE_INTEGER,
      align: 'center',
      render: (r) => r.team.priority ?? '—'
    }
  ]
  if (info.readinessAvailable !== false)
    fields.push(
      {
        key: 'status',
        header: 'Readiness',
        headerClassName: 'w-26',
        sortValue: (r) => teamStates[r.status].order,
        render: (r) => <Readiness row={r} />
      },
      {
        key: 'floor',
        header: 'Gear floor',
        headerClassName: 'w-20',
        align: 'center',
        sortValue: (r) => r.readiness?.floor_rank_index ?? -1,
        render: (r) => <Floor row={r} />
      }
    )
  return fields
}

export default function MetaTeamTable(info: MetaTeamTableProps) {
  const {
    teams,
    readinessById,
    usedByUnit,
    catalog,
    loading,
    side,
    onSide,
    counts,
    onMinRank,
    minRankIndex,
    readinessAvailable = true
  } = info
  const [text, search] = useState('')
  const [state, choose] = useState<TeamStatus | 'all'>('all')
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: readinessAvailable ? 'status' : 'priority',
    direction: 'asc'
  })
  const rows = sharedRows(teams, readinessById, usedByUnit)
  const shown = rows.filter(
    (r) =>
      (state === 'all' || state === r.status) &&
      matchesTeam(r.team, text, catalog)
  )
  const extras =
    Number(state !== 'all') + Number(minRankIndex != null && minRankIndex !== 9)
  const ready = shown.filter((r) => r.status === 'ready').length
  const reset = () => {
    search('')
    choose('all')
    if (minRankIndex !== 9) onMinRank?.(9)
  }
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        {side && onSide && counts && (
          <SegmentedToggle<WarSide>
            label="Team side"
            value={side}
            onChange={onSide}
            className="w-full sm:w-auto [&_button]:min-h-11 [&_button]:px-2 sm:[&_button]:px-4 sm:[&_button]:text-sm"
            options={(['offense', 'defense'] as const).map((key) => ({
              value: key,
              label:
                (key === 'offense' ? 'Offense' : 'Defense') +
                (loading ? '' : ' (' + counts[key] + ')')
            }))}
          />
        )}
        <h2 className="text-sm font-semibold" aria-live="polite">
          Shared teams{' '}
          {!loading && (
            <span className="tabular-nums">
              {shown.length === rows.length
                ? rows.length
                : shown.length + ' of ' + rows.length}
            </span>
          )}
          {readinessAvailable && !loading && minRankIndex != null && (
            <span className="font-normal text-secondary-wh40k">
              {' '}
              · {ready} ready at {getRankName(minRankIndex)}
            </span>
          )}
        </h2>
      </div>
      <FilterBar
        inlineSearch
        secondaryInlineOnWide
        secondaryLabel="Filters"
        search={
          <input
            type="search"
            aria-label="Search shared teams"
            placeholder="Team, hero or target"
            className={input + ' w-32 flex-1 basis-32'}
            value={text}
            onChange={(e) => search(e.target.value)}
          />
        }
        secondaryFilters={
          readinessAvailable && (
            <>
              <select
                aria-label="Team status"
                value={state}
                className={input + ' w-full flex-1 basis-40 sm:max-w-48'}
                onChange={(e) => choose(e.target.value as TeamStatus | 'all')}
              >
                <option value="all">All statuses</option>
                {Object.entries(teamStates).map(([id, value]) => (
                  <option value={id} key={id}>
                    {value.label}
                  </option>
                ))}
              </select>
              {onMinRank && minRankIndex != null && (
                <select
                  aria-label="Minimum gear rank"
                  className={input + ' w-full flex-1 basis-52 sm:max-w-56'}
                  value={minRankIndex}
                  onChange={(e) => onMinRank(Number(e.target.value))}
                >
                  {RANK_OPTIONS.map((r) => (
                    <option value={r.index} key={r.index}>
                      Min. {r.label}
                    </option>
                  ))}
                </select>
              )}
            </>
          )
        }
        activeSecondaryCount={extras}
        activeCount={extras + Number(!!text)}
        onReset={reset}
      />
      {loading ? (
        <Panel>
          <p className="text-sm" role="status">
            Checking gear ranks…
          </p>
        </Panel>
      ) : rows.length ? (
        <DataTable
          aria-label="Shared teams"
          key={readinessAvailable ? 'guild' : 'cluster'}
          tableFrom="xl"
          className="xl:overflow-hidden xl:rounded-xl xl:border xl:border-(--card-border) xl:bg-(--card-bg)"
          tableClassName="table-fixed [&_th]:whitespace-normal! [&_td]:py-3! [&_th[scope=row]]:py-3! [&_thead_button]:px-1!"
          sort={sort}
          onSortChange={setSort}
          mobileCard={(row) => <TeamCard row={row} info={info} />}
          rows={shown}
          rowKey={(r) => r.team.id}
          columns={teamColumns(info)}
          density="compact"
          empty={
            <p role="status" className="py-8 text-center text-sm">
              No matching teams. Try another search or reset filters.
            </p>
          }
        />
      ) : (
        <Panel>
          <h3 className="text-sm font-semibold">No shared teams</h3>
          <p className="mt-1 text-sm text-secondary-wh40k">
            {info.canEdit
              ? 'Create a team or check the other side.'
              : 'Try the other side or a different guild.'}
          </p>
        </Panel>
      )}
    </div>
  )
}
