import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { DataTable, Stat, type DataTableColumn } from '@tacticus/ui-kit'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import {
  type MemberGapColumnKey,
  type MemberGapData,
  type MemberGapsResponse,
  type SortDirection,
  type SortField,
  ScoreDisplay,
  StatusBadge,
  statuses,
  rosterLabel,
  performanceLabel
} from './member-gap-analysis-shared'

export function MemberName({
  member,
  report
}: {
  member: MemberGapData
  report: MemberGapsResponse
}) {
  const ambiguous = report.members.some(
    (other) =>
      other.player_id !== member.player_id &&
      other.display_name.trim().toLowerCase() ===
        member.display_name.trim().toLowerCase()
  )
  if (ambiguous || !member.display_name || member.display_name === 'Unknown')
    return (
      <span className="font-semibold wrap-anywhere">
        {member.display_name || 'Unknown'}
      </span>
    )
  return (
    <PlayerLink
      playerName={member.display_name}
      guild={report.guild_code}
      season={report.season}
      className="inline-flex min-h-11 min-w-11 items-center gap-1 py-1 font-semibold whitespace-normal wrap-anywhere text-(--accent)"
    >
      <span>{member.display_name}</span>
      <ArrowUpRight aria-hidden className="size-4 shrink-0" />
    </PlayerLink>
  )
}

export function MemberScores({
  report,
  rows,
  coach,
  inspect
}: {
  report: MemberGapsResponse
  rows: MemberGapData[]
  coach: boolean
  inspect: (member: MemberGapData) => void
}) {
  const [sort, setSort] = useState<{
    key: SortField
    direction: SortDirection
  }>({ key: 'score', direction: 'asc' })
  const unknown =
    sort.direction === 'asc'
      ? Number.POSITIVE_INFINITY
      : Number.NEGATIVE_INFINITY
  function targets(member: MemberGapData) {
    if (!member.target_scores.length)
      return (
        <span className="text-xs text-secondary-wh40k">
          {member.has_roster ? 'No targets' : 'No roster'}
        </span>
      )
    const strong = member.target_scores.filter(
      (score) => score.status === 'strong'
    ).length
    const total = member.target_scores.length
    return (
      <button
        type="button"
        onClick={() => inspect(member)}
        className={
          'inline-flex min-h-11 min-w-11 flex-wrap items-center justify-center gap-x-2 rounded-lg border px-3 py-1 text-xs font-semibold wrap-anywhere text-(--accent) hover:bg-(--hover-bg) ' +
          (coach && strong
            ? 'border-(--accent) bg-(--hover-bg)'
            : 'border-(--card-border)')
        }
      >
        <span>
          View {total} {total === 1 ? 'target' : 'targets'}
          <span className="sr-only"> for {member.display_name}</span>
        </span>
        {coach && strong > 0 && (
          <span className="text-primary-wh40k">· {strong} strong</span>
        )}
      </button>
    )
  }
  const columns: DataTableColumn<MemberGapData, MemberGapColumnKey>[] = [
    {
      key: 'name',
      rowHeader: true,
      header: 'Member',
      sortValue: (m) => m.display_name,
      render: (m) => (
        <div className="max-w-52 text-sm">
          <MemberName member={m} report={report} />
        </div>
      )
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (m) =>
        m.overall_score == null ? unknown : statuses.indexOf(m.status),
      render: (m) => <StatusBadge status={m.status} />
    },
    {
      key: 'score',
      header: 'Score',
      sortValue: (m) => m.overall_score ?? unknown,
      render: (m) => <ScoreDisplay score={m.overall_score} />
    },
    {
      key: 'roster_count',
      header: 'Roster',
      sortValue: (m) => (m.has_roster ? m.roster_count : unknown),
      render: (m) => (
        <span className="text-xs whitespace-normal text-secondary-wh40k">
          {rosterLabel(m)}
        </span>
      )
    },
    {
      key: 'performance',
      header: 'Vs guild avg',
      sortValue: (m) => m.performance_vs_guild_avg ?? unknown,
      render: (m) => (
        <span className="text-sm font-semibold tabular-nums">
          {performanceLabel(m.performance_vs_guild_avg)}
        </span>
      )
    },
    { key: 'targets', header: 'Targets', sortable: false, render: targets }
  ]
  return (
    <DataTable
      aria-label="Member scores"
      columns={columns}
      rows={rows}
      rowKey={(m) => m.player_id}
      sort={sort}
      onSortChange={(next) => {
        if (next.key === 'targets') return
        setSort({
          key: next.key,
          direction: sort.key === next.key ? next.direction : 'asc'
        })
      }}
      density="compact"
      stickyHeader
      stickyFirstColumn
      mobileCard={(m) => (
        <div className="grid min-w-0 gap-1.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <MemberName member={m} report={report} />
            <StatusBadge status={m.status} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Stat
              label="Score"
              value={<ScoreDisplay score={m.overall_score} />}
            />
            <Stat
              label="Vs guild avg"
              value={performanceLabel(m.performance_vs_guild_avg)}
            />
            {targets(m)}
          </div>
          <span className="text-xs text-secondary-wh40k">{rosterLabel(m)}</span>
        </div>
      )}
    />
  )
}
