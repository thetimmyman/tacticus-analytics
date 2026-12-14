'use client'

import { useState, useId } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { PlayerMapping } from '@tacticus/app-core/types'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { buildAvatarFrameMap, type AvatarFrame } from '@/app/lib/utils/avatar'
import type {
  ExtendedMember,
  MemberActionType,
  SortColumn,
  TokenUsageData,
  BossPerformanceData,
  MetaTeam
} from './types'
import type {
  MetaTeamOption,
  PlayerMetaRoleRow
} from './LeaderRoleOverrideCell'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { assignmentLabel } from './directory'
import {
  Actions,
  Best,
  Claim,
  MemberTitle,
  Ready,
  Role
} from './member-list-shared'
import { MemberRecord } from './MemberRecord'
import { MemberMobileCards } from './MemberMobileCards'

export interface MemberListTableProps {
  performanceError?: boolean
  performanceLoading?: boolean
  rosterCount?: number
  members: ExtendedMember[]
  tokenData: Record<string, TokenUsageData>
  tokenDataError?: string | null
  tokenDataLoading?: boolean
  bossPerformanceData: Record<string, BossPerformanceData[]>
  metaTeams: MetaTeam[]
  selectedSeason: string
  sortConfig: { column: SortColumn; direction: 'asc' | 'desc' }
  onSort: (column: SortColumn) => void
  onOpenAction: (member: ExtendedMember, action: MemberActionType) => void
  canEditMember: (member: PlayerMapping) => boolean
  canInviteMember?: boolean
  hasCluster?: boolean
  avatarFrames?: AvatarFrame[]
  guildCode?: string
  metaTeamOptions?: MetaTeamOption[]
  metaRolesByUser?: Record<string, PlayerMetaRoleRow[]>
  roleNotice?: React.ReactNode
  canEditMetaRoles?: boolean
  onMetaRolesChange?: (userId: string, newRows: PlayerMetaRoleRow[]) => void
  isAppAdmin?: boolean
}

const labels = {
  player: 'Player',
  role: 'Role',
  status: 'Profile',
  token: 'Tokens',
  assignment: 'Assignment',
  performance: 'Best vs guild',
  notes: 'Officer notes'
} as const

export function MemberListTable(directory: MemberListTableProps) {
  const {
    members,
    avatarFrames = [],
    guildCode = '',
    selectedSeason,
    rosterCount = members.length,
    sortConfig,
    onSort
  } = directory
  const [selectedId, inspect] = useState<string | null>(null)
  const title = useId()
  const selected = members.find((m) => m.player_id === selectedId)
  const frames = buildAvatarFrameMap(avatarFrames)
  const keys = (Object.keys(labels) as SortColumn[]).filter(
    (key) => selectedSeason || !(key === 'token' || key === 'performance')
  )
  const columns: DataTableColumn<ExtendedMember, SortColumn | 'actions'>[] =
    keys.map((key) => ({
      key,
      header: labels[key],
      render: (member: ExtendedMember) => {
        switch (key) {
          case 'player':
            return (
              <button
                type="button"
                className="flex min-h-11 w-full min-w-36 max-w-56 items-center rounded-lg hover:bg-(--hover-bg)"
                aria-haspopup="dialog"
                onClick={() => inspect(member.player_id)}
              >
                <MemberTitle
                  member={member}
                  guildCode={guildCode}
                  frames={frames}
                />
              </button>
            )
          case 'role':
            return <Role member={member} />
          case 'status':
            return <Claim member={member} />
          case 'token':
            return <Ready member={member} directory={directory} />
          case 'assignment':
            return (
              <span className="block min-w-24 max-w-40 wrap-anywhere">
                {assignmentLabel(member)}
                {member.secondary_boss && (
                  <span className="block text-xs text-secondary-wh40k">
                    {member.primary_boss ? '+1 backup' : 'Backup only'}
                  </span>
                )}
              </span>
            )
          case 'performance':
            return <Best member={member} directory={directory} />
          case 'notes':
            return (
              <span className="line-clamp-2 max-w-48 text-xs wrap-anywhere text-secondary-wh40k">
                {member.officer_notes || '—'}
              </span>
            )
        }
      }
    }))
  columns.push({
    key: 'actions',
    header: 'Actions',
    sortable: false,
    align: 'right',
    render: (m) => <Actions member={m} directory={directory} />
  })
  const message = rosterCount
    ? 'No members match your current filters.'
    : 'No members to show.'
  const ascending = sortConfig.direction === 'asc'
  const Arrow = ascending ? ArrowUp : ArrowDown
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p
          role="status"
          aria-atomic="true"
          className="text-sm text-secondary-wh40k"
        >
          <strong className="text-primary-wh40k">{members.length}</strong>
          {members.length !== rosterCount ? ' of ' + rosterCount : ''}{' '}
          {rosterCount === 1 ? 'member' : 'members'}
        </p>
        {members.length > 0 && (
          <div className="flex items-center gap-1 lg:hidden">
            <select
              aria-label="Sort members by"
              value={sortConfig.column}
              onChange={(e) => onSort(e.target.value as SortColumn)}
              className="h-11 max-w-36 rounded-lg border border-(--card-border) bg-(--card-bg) pl-2 text-sm font-semibold [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]"
            >
              {keys.map((k) => (
                <option key={k} value={k}>
                  {labels[k]}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-lg border border-(--card-border) bg-(--card-bg) hover:bg-(--hover-bg)"
              aria-label={
                labels[sortConfig.column] +
                (ascending
                  ? ' ascending. Sort descending'
                  : ' descending. Sort ascending')
              }
              onClick={() => onSort(sortConfig.column)}
            >
              <Arrow className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <div className="hidden lg:block">
        <DataTable
          rows={members}
          columns={columns}
          rowKey={(member) => member.player_id}
          sort={{ key: sortConfig.column, direction: sortConfig.direction }}
          onSortChange={({ key }) => {
            if (key !== 'actions') onSort(key)
          }}
          externallySorted
          empty={
            <div className="p-6 text-center text-sm text-secondary-wh40k">
              {message}
            </div>
          }
        />
      </div>
      <MemberMobileCards
        directory={directory}
        frames={frames}
        message={message}
      />
      {selected && (
        <ModalShell size="md" titleId={title} onClose={() => inspect(null)}>
          <h2 id={title}>
            <MemberTitle
              member={selected}
              guildCode={guildCode}
              frames={frames}
              showRole
            />
          </h2>
          <MemberRecord member={selected} directory={directory} />
        </ModalShell>
      )}
    </div>
  )
}
