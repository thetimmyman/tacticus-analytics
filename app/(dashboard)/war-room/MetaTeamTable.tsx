'use client'

import { useMemo } from 'react'
import { Pencil, Trash } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  type DataTableColumn
} from '@tacticus/ui-kit'
import type { HeroCatalog } from '@/app/lib/catalogs'
import type { RosterHero } from '@/app/lib/hooks/shared/types'
import { RankIcon } from '@/app/(dashboard)/roster/components/RankIcon'
import HeroCard from './HeroCard'
import MowHint from './MowHint'
import type { MetaInsightsSnapshot } from '@/app/lib/war/meta-insights/meta-insights'
import { statusOf } from './team-status'
import type { MetaTeam, MetaTeamHero, TeamReadiness, TeamStatus } from './types'

interface MetaTeamTableProps {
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

const STATUS: Record<
  TeamStatus,
  { label: string; variant: 'success' | 'secondary' | 'destructive' }
> = {
  ready: { label: 'ready', variant: 'success' },
  used: { label: 'used', variant: 'secondary' },
  'not-ready': { label: 'not ready', variant: 'destructive' }
}

interface TeamRow {
  team: MetaTeam
  status: TeamStatus
  readiness: TeamReadiness | undefined
  missing: Set<string>
}

const STATUS_ORDER: Record<TeamStatus, number> = {
  ready: 0,
  'not-ready': 1,
  used: 2
}

/** Unset values sort after every set value in ascending order. */
const UNSET_LAST = Number.MAX_SAFE_INTEGER

function missingUnitIds(readiness: TeamReadiness | undefined): Set<string> {
  if (!readiness?.missing_units?.length) return new Set()
  return new Set(readiness.missing_units.map((unit) => unit.unitId))
}

export default function MetaTeamTable({
  teams,
  readinessById,
  usedByUnit,
  catalog,
  canEdit,
  onEdit,
  onDelete,
  getHeroById,
  readinessAvailable = true,
  rosterStatus,
  minRankIndex,
  metaSnapshot = null,
  onUseMow
}: MetaTeamTableProps) {
  const rows = useMemo<TeamRow[]>(() => {
    return teams
      .map((team) => {
        const readiness = readinessById.get(team.id)
        return {
          team,
          status: statusOf(team, readiness, usedByUnit),
          readiness,
          missing: missingUnitIds(readiness)
        }
      })
      .sort((a, b) => {
        if (a.status !== b.status) {
          return STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
        }
        const priorityA = a.team.priority ?? Number.MAX_SAFE_INTEGER
        const priorityB = b.team.priority ?? Number.MAX_SAFE_INTEGER
        if (priorityA !== priorityB) return priorityA - priorityB
        const floorA = a.readiness?.floor_rank_index ?? Number.MAX_SAFE_INTEGER
        const floorB = b.readiness?.floor_rank_index ?? Number.MAX_SAFE_INTEGER
        return floorA - floorB
      })
  }, [readinessById, teams, usedByUnit])

  const columns = useMemo<DataTableColumn<TeamRow>[]>(() => {
    const base: DataTableColumn<TeamRow>[] = [
      {
        key: 'team',
        header: 'Team',
        sortValue: ({ team }) => team.name,
        render: ({ team }) => (
          <div className="min-w-40">
            <div className="font-semibold text-primary-wh40k">{team.name}</div>
            <MowHint
              team={team}
              snapshot={metaSnapshot}
              onUseMow={canEdit ? onUseMow : undefined}
            />
            {team.notes ? (
              <div
                className="mt-0.5 max-w-sm truncate text-xs text-(--text-tertiary)"
                title={team.notes}
              >
                {team.notes}
              </div>
            ) : null}
          </div>
        )
      },
      {
        key: 'useAgainst',
        header: 'Use against',
        sortValue: ({ team }) => team.use_against ?? '',
        render: ({ team }) =>
          team.use_against ? (
            <div
              className="max-w-xs text-sm text-(--text-secondary)"
              title={team.use_against}
            >
              {team.use_against}
            </div>
          ) : (
            <span className="text-(--text-tertiary)">—</span>
          )
      },
      {
        key: 'priority',
        header: 'Priority',
        sortValue: ({ team }) => team.priority ?? UNSET_LAST,
        align: 'right',
        render: ({ team }) =>
          team.priority == null ? (
            <span className="text-(--text-tertiary)">—</span>
          ) : (
            team.priority
          )
      },
      ...(readinessAvailable
        ? ([
            {
              key: 'status',
              header: 'Readiness',
              sortValue: ({ status }) => STATUS_ORDER[status],
              render: ({ status }) => (
                <Badge variant={STATUS[status].variant}>
                  {STATUS[status].label}
                </Badge>
              )
            },
            {
              key: 'floor',
              header: 'Gear floor',
              // A team with no floor (nothing owned) ranks below every rank.
              sortValue: ({ readiness }) => readiness?.floor_rank_index ?? -1,
              render: ({ readiness }) =>
                readiness?.floor_rank_index != null ? (
                  <span title={readiness.floor_rank_name ?? undefined}>
                    <RankIcon rank={readiness.floor_rank_index} size="sm" />
                  </span>
                ) : (
                  <span
                    aria-label="No team floor"
                    className="text-(--text-tertiary)"
                  >
                    —
                  </span>
                )
            }
          ] satisfies DataTableColumn<TeamRow>[])
        : []),
      {
        key: 'heroes',
        header: 'Heroes',
        sortValue: ({ team }) => team.heroes.length,
        render: ({ team, missing }) => (
          <div className="flex min-w-48 flex-wrap items-start gap-1.5">
            {team.heroes.map((hero: MetaTeamHero) => (
              <HeroCard
                key={hero.unitId}
                unitId={hero.unitId}
                role={hero.role}
                catalog={catalog}
                usedCount={usedByUnit.get(hero.unitId) ?? 0}
                notReady={missing.has(hero.unitId)}
                rosterHero={getHeroById(hero.unitId)}
                rosterStatus={rosterStatus}
                floorRankIndex={minRankIndex}
              />
            ))}
          </div>
        )
      }
    ]

    if (!canEdit) return base

    return [
      ...base,
      {
        key: 'actions',
        header: 'Actions',
        sortable: false,
        align: 'right',
        render: ({ team }) => (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => onEdit(team)}
              aria-label={`Edit ${team.name}`}
              title={`Edit ${team.name}`}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-(--text-tertiary) hover:text-red-500"
              onClick={() => onDelete(team)}
              aria-label={`Delete ${team.name}`}
              title={`Delete ${team.name}`}
            >
              <Trash className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )
      }
    ]
  }, [
    canEdit,
    metaSnapshot,
    onUseMow,
    catalog,
    getHeroById,
    minRankIndex,
    onDelete,
    onEdit,
    readinessAvailable,
    rosterStatus,
    usedByUnit
  ])

  return (
    <Card className="border-(--card-border) bg-(--bg-primary)">
      <CardHeader className="border-b border-(--card-border) pb-4">
        <CardTitle className="text-base">
          Shared teams ({teams.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <DataTable
          mobileCard="auto"
          rows={rows}
          columns={columns}
          rowKey={({ team }) => team.id}
          density="compact"
          empty={<EmptyState title="No shared teams" className="py-10" />}
        />
      </CardContent>
    </Card>
  )
}
