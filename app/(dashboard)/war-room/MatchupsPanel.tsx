'use client'

import { useMemo, useState } from 'react'
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type DataTableColumn
} from '@tacticus/ui-kit'
import {
  BOUNCE_RISK_RATE,
  battlefieldLevels,
  defenceHoldRate,
  defenceTypes,
  formatCount,
  levelHolds,
  rankAttacksAgainst,
  teamTypeOf,
  type RankedAttack,
  type MetaInsightsSnapshot
} from '@/app/lib/war/meta-insights/meta-insights'
import { statusOf } from './team-status'
import type { MetaTeam, TeamReadiness, TeamStatus } from './types'

const pct = (rate: number) => `${Math.round(rate * 100)}%`
const STATUS: Record<
  TeamStatus,
  { label: string; variant: 'success' | 'secondary' | 'destructive' }
> = {
  ready: { label: 'ready', variant: 'success' },
  used: { label: 'used', variant: 'secondary' },
  'not-ready': { label: 'not ready', variant: 'destructive' }
}
const muted = <span className="text-(--text-tertiary)">—</span>

interface Props {
  snapshot: MetaInsightsSnapshot
  offense: MetaTeam[]
  defense: MetaTeam[]
  readinessById: Map<string, TeamReadiness>
  usedByUnit: Map<string, number>
}

export default function MatchupsPanel({
  snapshot,
  offense,
  defense,
  readinessById,
  usedByUnit
}: Props) {
  const types = useMemo(() => defenceTypes(snapshot), [snapshot])
  const [enemy, setEnemy] = useState(types[0] ?? '')
  const ranked = useMemo(
    () => rankAttacksAgainst(offense, enemy, snapshot),
    [offense, enemy, snapshot]
  )
  const hold = enemy ? defenceHoldRate(enemy, snapshot) : null
  const levels = battlefieldLevels(snapshot)
  const seasons = snapshot.seasons
  const source = `Seasons ${seasons[0]}–${seasons[seasons.length - 1]} · ${formatCount(snapshot.battles)} battles · updated ${snapshot.generatedAt.slice(0, 10)}`

  const attackColumns: DataTableColumn<RankedAttack<MetaTeam>>[] = [
    {
      key: 'team',
      header: 'Team',
      sortable: false,
      render: ({ team }) => (
        <span className="font-semibold text-primary-wh40k">{team.name}</span>
      )
    },
    {
      key: 'type',
      header: 'Type',
      sortable: false,
      render: ({ teamType }) => teamType ?? 'unknown type'
    },
    {
      key: 'status',
      header: 'Readiness',
      sortable: false,
      render: ({ team }) => {
        const status = statusOf(team, readinessById.get(team.id), usedByUnit)
        return (
          <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>
        )
      }
    },
    {
      key: 'rate',
      header: 'Clear rate',
      align: 'right',
      sortable: false,
      render: ({ matchup }) =>
        matchup ? (
          matchup.rate < BOUNCE_RISK_RATE ? (
            <span className="font-semibold text-red-500">
              {pct(matchup.rate)}{' '}
              <span className="text-xs font-normal">likely to bounce</span>
            </span>
          ) : (
            <span className="font-semibold">{pct(matchup.rate)}</span>
          )
        ) : (
          <span className="text-(--text-tertiary)">no data</span>
        )
    },
    {
      key: 'battles',
      header: 'Battles',
      align: 'right',
      sortable: false,
      render: ({ matchup }) => (matchup ? formatCount(matchup.battles) : muted)
    }
  ]

  const levelColumns: DataTableColumn<MetaTeam>[] = [
    {
      key: 'team',
      header: 'Defence team',
      sortable: false,
      render: (team) => (
        <span className="font-semibold text-primary-wh40k">{team.name}</span>
      )
    },
    {
      key: 'type',
      header: 'Type',
      sortable: false,
      render: (team) => teamTypeOf(team) ?? 'unknown type'
    },
    ...levels.map((level): DataTableColumn<MetaTeam> => ({
      key: `level-${level}`,
      header: `Level ${level}`,
      align: 'right',
      sortable: false,
      render: (team) => {
        const teamType = teamTypeOf(team)
        const rate = teamType ? levelHolds(teamType, snapshot)[level] : null
        return rate ? pct(rate.rate) : muted
      }
    }))
  ]

  return (
    <div className="space-y-6">
      <Card className="border-(--card-border) bg-(--bg-primary)">
        <CardHeader className="border-b border-(--card-border) pb-4">
          <CardTitle className="text-base">
            Who should hit this defence?
          </CardTitle>
          <p className="text-xs text-(--text-tertiary)">{source}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <Select value={enemy} onValueChange={setEnemy}>
              <SelectTrigger className="w-56" aria-label="Enemy defence">
                <SelectValue placeholder="Enemy defence" />
              </SelectTrigger>
              <SelectContent>
                {types.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {hold ? (
              <span className="text-(--text-tertiary)">
                holds {pct(hold.rate)} of attacks across the meta
              </span>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            mobileCard="auto"
            rows={ranked}
            columns={attackColumns}
            rowKey={({ team }) => team.id}
            density="compact"
            empty={<EmptyState title="No offense teams" className="py-10" />}
          />
        </CardContent>
      </Card>

      <Card className="border-(--card-border) bg-(--bg-primary)">
        <CardHeader className="border-b border-(--card-border) pb-4">
          <CardTitle className="text-base">
            Defence placement: hold rate by battlefield level
          </CardTitle>
          <p className="text-xs text-(--text-tertiary)">
            Higher levels favour attackers. “—” means too few battles, not zero.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            mobileCard="auto"
            rows={defense}
            columns={levelColumns}
            rowKey={(team) => team.id}
            density="compact"
            empty={<EmptyState title="No defence teams" className="py-10" />}
          />
        </CardContent>
      </Card>
      <p className="text-xs text-(--text-tertiary)">
        Rates come from recorded guild-war battles grouped by team type. They
        show what usually works, not a guarantee: ranks, gear and zone buffs are
        not taken into account.
      </p>
    </div>
  )
}
