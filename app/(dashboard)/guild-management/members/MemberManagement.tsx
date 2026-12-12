'use client'

import { useId, useState, useCallback, useEffect, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import type { PlayerRole } from '@tacticus/app-core/types'
import { useMetaTeams } from '@/app/hooks/useMetaTeams'
import { PageHeader, SegmentedToggle } from '@tacticus/ui-kit'
import {
  directoryRows,
  profileScope,
  type ProfileScope
} from './components/directory'
import { useCanEditMember } from '@/app/hooks/useCanEditMember'
import dynamic from 'next/dynamic'
import {
  MemberFilters,
  MemberListTable,
  MemberActionModals,
  MemberAvailabilitySummary,
  useMemberData,
  resolveSelectedSeason,
  type ExtendedMember,
  type MemberActionType,
  type RoleFilter,
  type SortColumn,
  BOSS_DISPLAY_NAMES
} from './components'
import type { PlayerMetaRoleRow } from './components/LeaderRoleOverrideCell'
import type { AvatarFrame } from '@/app/lib/utils/avatar'

const PlayerActivityChart = dynamic(
  () =>
    import('./components/PlayerActivityChart').then((mod) => ({
      default: mod.PlayerActivityChart
    })),
  { ssr: false, loading: () => <p role="status">Loading activity…</p> }
)

interface MemberManagementProps {
  initialMembers: ExtendedMember[]
  userRole: PlayerRole
  userGuildCode: string
  claimedProfiles: number
  initialVeteranCount?: number
  hasCluster?: boolean
  initialSeason?: string
  avatarFrames?: AvatarFrame[]
  userTimezone?: string
  isAppAdmin?: boolean
}

export default function MemberManagement({
  initialMembers,
  userRole,
  userGuildCode,
  claimedProfiles,
  initialVeteranCount = 0,
  hasCluster = true,
  initialSeason = '',
  avatarFrames = [],
  userTimezone,
  isAppAdmin = false
}: MemberManagementProps) {
  const [members, setMembers] = useState<ExtendedMember[]>(initialMembers)
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [actionMember, setActionMember] = useState<ExtendedMember | null>(null)
  const [activeAction, setActiveAction] = useState<MemberActionType | null>(
    null
  )
  const [sortConfig, setSortConfig] = useState<{
    column: SortColumn
    direction: 'asc' | 'desc'
  }>({
    column: 'role',
    direction: 'asc'
  })

  const [scope, setScope] = useState<ProfileScope>('all')
  const [view, setView] = useState<'members' | 'activity'>('members')
  const [showActivity, setShowActivity] = useState(false)
  const id = useId()
  const tab = (name: 'members' | 'activity') => ({
    id: id + '-' + name + '-panel',
    'aria-labelledby': id + '-' + name,
    role: 'tabpanel',
    hidden: view !== name
  })

  // The nav writes ?season= only on change, so fall back to the server season ('' hides columns).
  const searchParams = useSearchParams()
  const selectedSeason = resolveSelectedSeason(
    searchParams.get('season'),
    initialSeason
  )

  const {
    tokenData,
    tokenDataError,
    tokenDataLoading,
    refetchTokenData,
    bossPerformanceData,
    performanceError,
    performanceLoading,
    retryPerformance,
    availableBosses
  } = useMemberData({
    userGuildCode,
    selectedSeason
  })

  const { metaTeams: metaTeamRecords, loading: metaTeamsLoading } =
    useMetaTeams()
  const metaTeams = useMemo(
    () =>
      metaTeamRecords.map(
        (team: { team_name: string; display_name?: string | null }) => ({
          team_name: team.team_name,
          display_name: team.display_name ?? team.team_name
        })
      ),
    [metaTeamRecords]
  )

  // One fetch for all player_meta_roles, sliced per row, avoids an N+1 of per-cell calls.
  const [metaRolesByUser, setMetaRolesByUser] = useState<
    Record<string, PlayerMetaRoleRow[]>
  >({})
  const [roleRead, setRoleRead] = useState<'loading' | 'failed' | 'ready'>(
    'loading'
  )
  const [reloadRoles, setReloadRoles] = useState(0)
  const roleNotice =
    roleRead === 'failed' ? (
      <p role="alert" className="text-sm text-secondary-wh40k">
        Herald roles unavailable.{' '}
        <button
          type="button"
          className="min-h-11 font-semibold underline"
          onClick={() => {
            setRoleRead('loading')
            setReloadRoles((x) => x + 1)
          }}
        >
          Retry roles
        </button>
      </p>
    ) : roleRead === 'loading' ? (
      <p role="status" className="text-sm text-secondary-wh40k">
        Loading roles…
      </p>
    ) : null
  const metaTeamOptions = useMemo(
    () =>
      metaTeamRecords.map((t) => ({
        id: t.id,
        team_name: t.team_name,
        description: t.description ?? null
      })),
    [metaTeamRecords]
  )

  useEffect(() => {
    if (!userGuildCode) return
    let cancelled = false
    const run = async () => {
      try {
        const res = await fetch(
          `/api/player-meta-roles?guild_code=${encodeURIComponent(userGuildCode)}`
        )
        const body = await res.json().catch(() => null)
        if (cancelled) return
        if (!res.ok || !Array.isArray(body?.rows))
          throw new Error('Herald roles unavailable')
        const rows: PlayerMetaRoleRow[] = body.rows
        const grouped: Record<string, PlayerMetaRoleRow[]> = {}
        rows.forEach((r) => {
          if (!r.user_id) return
          const roles = grouped[r.user_id] ?? []
          roles.push(r)
          grouped[r.user_id] = roles
        })
        setMetaRolesByUser(grouped)
        setRoleRead('ready')
      } catch {
        if (!cancelled) setRoleRead('failed')
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [userGuildCode, reloadRoles])

  const handleMetaRolesChange = useCallback(
    (userId: string, newRows: PlayerMetaRoleRow[]) => {
      setMetaRolesByUser((prev) => ({ ...prev, [userId]: newRows }))
    },
    []
  )

  const canEditMetaRoles = userRole === 'officer' || userRole === 'leader'

  const roleOptions = useMemo(() => {
    const uniqueRoles = new Set<PlayerRole>()
    initialMembers.forEach((member) => {
      if (member.role) uniqueRoles.add(member.role)
    })
    return Array.from(uniqueRoles).sort()
  }, [initialMembers])

  const roleBreakdown = useMemo(() => {
    const map = new Map<PlayerRole, number>()
    members.forEach((member) => {
      if (member.role) {
        map.set(member.role, (map.get(member.role) ?? 0) + 1)
      }
    })
    return map
  }, [members])

  const sortedMembers = useMemo(
    () =>
      directoryRows(
        members,
        { search: searchTerm, role: roleFilter, scope, sort: sortConfig },
        tokenData,
        bossPerformanceData
      ),
    [
      members,
      searchTerm,
      roleFilter,
      scope,
      sortConfig,
      tokenData,
      bossPerformanceData
    ]
  )
  const handleSort = useCallback((column: SortColumn) => {
    setSortConfig((prev) => {
      if (prev.column === column) {
        return { column, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
      }
      return {
        column,
        direction:
          column === 'token' || column === 'performance' ? 'desc' : 'asc'
      }
    })
  }, [])

  const openActionModal = useCallback(
    (member: ExtendedMember, action: MemberActionType) => {
      setActionMember(member)
      setActiveAction(action)
    },
    []
  )

  const closeActionModal = useCallback(() => {
    setActionMember(null)
    setActiveAction(null)
  }, [])

  const handleMemberUpdate = useCallback(
    (updatedMember: Partial<ExtendedMember> & { player_id: string }) => {
      setMembers((prev) =>
        prev.map((m) =>
          m.player_id === updatedMember.player_id
            ? { ...m, ...updatedMember }
            : m
        )
      )
      if (selectedSeason && 'hasApiKey' in updatedMember) refetchTokenData()
    },
    [refetchTokenData, selectedSeason]
  )

  const canEditMember = useCanEditMember(userRole)

  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="Guild members"
        description={
          <>
            {selectedSeason && <>Season {selectedSeason} · </>}
            {members === initialMembers
              ? claimedProfiles
              : members.filter((m) => m.user_id).length}{' '}
            of {members.length} claimed · {initialVeteranCount} five-season{' '}
            {initialVeteranCount === 1 ? 'veteran' : 'veterans'}
          </>
        }
        actions={
          <SegmentedToggle<'members' | 'activity'>
            semantics="tab"
            label="Guild members"
            idPrefix={id}
            className="no-transition w-full [&_button]:min-h-11 [&_button]:text-sm sm:w-auto sm:[&_button]:px-4"
            value={view}
            onChange={(value) => {
              setView(value)
              if (value === 'activity') setShowActivity(true)
            }}
            options={[
              {
                value: 'members',
                label: 'Members',
                controls: tab('members').id
              },
              {
                value: 'activity',
                label: 'Activity by hour',
                controls: tab('activity').id
              }
            ]}
          />
        }
      />
      <div {...tab('members')} className="space-y-(--kit-gap)">
        <MemberAvailabilitySummary
          members={members}
          tokenData={tokenData}
          tokenDataLoading={tokenDataLoading}
          tokenDataError={tokenDataError}
          onRetryTokenData={refetchTokenData}
          selectedSeason={selectedSeason}
        />

        {performanceError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-x-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-(--kit-pad) text-sm"
          >
            <span>
              {Object.keys(bossPerformanceData).length
                ? 'Showing the last boss results.'
                : 'Boss results unavailable.'}
            </span>
            <button
              type="button"
              className="min-h-11 font-semibold underline"
              onClick={retryPerformance}
            >
              Retry results
            </button>
          </div>
        )}
        <MemberFilters
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          roleFilter={roleFilter}
          onRoleFilterChange={setRoleFilter}
          roleOptions={roleOptions}
          roleBreakdown={roleBreakdown}
          scope={scope}
          onScopeChange={setScope}
          unclaimed={members.filter((m) => profileScope(m, 'unclaimed')).length}
          unassigned={
            members.filter((m) => profileScope(m, 'unassigned')).length
          }
          rosterCount={members.length}
        />

        <MemberListTable
          members={sortedMembers}
          tokenData={tokenData}
          tokenDataError={tokenDataError}
          tokenDataLoading={tokenDataLoading}
          bossPerformanceData={bossPerformanceData}
          performanceError={performanceError}
          performanceLoading={performanceLoading}
          rosterCount={members.length}
          metaTeams={metaTeams}
          selectedSeason={selectedSeason}
          sortConfig={sortConfig}
          onSort={handleSort}
          onOpenAction={openActionModal}
          canEditMember={canEditMember}
          canInviteMember={userRole === 'officer' || userRole === 'leader'}
          hasCluster={hasCluster}
          avatarFrames={avatarFrames}
          guildCode={userGuildCode}
          metaTeamOptions={metaTeamOptions}
          metaRolesByUser={metaRolesByUser}
          roleNotice={roleNotice}
          canEditMetaRoles={canEditMetaRoles}
          onMetaRolesChange={handleMetaRolesChange}
          isAppAdmin={isAppAdmin}
        />
        <p className="text-sm text-secondary-wh40k">
          Roles sync from the game.{' '}
          {userRole === 'leader'
            ? 'Leaders can edit every member.'
            : 'Officers can edit members and invite unclaimed players.'}
        </p>
      </div>
      <div {...tab('activity')}>
        {showActivity && (
          <PlayerActivityChart
            guildCode={userGuildCode}
            season={selectedSeason}
            members={members}
            metaTeams={metaTeams}
            availableBosses={availableBosses}
            userTimezone={userTimezone}
          />
        )}
      </div>
      <MemberActionModals
        actionMember={actionMember}
        activeAction={activeAction}
        onClose={closeActionModal}
        onMemberUpdate={handleMemberUpdate}
        availableBosses={availableBosses}
        metaTeams={metaTeams}
        metaTeamsLoading={metaTeamsLoading}
        bossDisplayNames={BOSS_DISPLAY_NAMES}
        metaTeamOptions={metaTeamOptions}
        metaRolesByUser={metaRolesByUser}
        roleNotice={roleNotice}
        canEditMetaRoles={canEditMetaRoles}
        onMetaRolesChange={handleMetaRolesChange}
      />
    </div>
  )
}
