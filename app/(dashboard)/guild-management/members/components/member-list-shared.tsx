'use client'

import Link from 'next/link'
import {
  ArrowUpRight,
  ShieldCheck,
  KeyRound,
  ShieldAlert,
  Shield
} from 'lucide-react'
import { getRoleDisplayName } from '@/app/lib/auth/permissions'
import { MemberName } from '@/app/components/ui/MemberName'
import {
  getUserAvatar,
  resolvePlayerAvatar,
  type buildAvatarFrameMap
} from '@/app/lib/utils/avatar'
import {
  getApiKeyStatus,
  getTokenUsageSummary,
  getBombStatus,
  formatPerformancePercent
} from './utils'
import type { ExtendedMember } from './types'
import type { MemberListTableProps } from './MemberListTable'
import { MemberActionsDropdown } from './MemberActionsDropdown'
import { strongest } from './directory'

export interface MemberRowProps {
  member: ExtendedMember
  directory: MemberListTableProps
}
export type Frames = ReturnType<typeof buildAvatarFrameMap>

export function MemberTitle({
  member,
  frames,
  guildCode,
  showRole = false
}: {
  member: ExtendedMember
  frames: Frames
  guildCode: string
  showRole?: boolean
}) {
  const playerName = member.display_name || 'Unknown'
  const url = resolvePlayerAvatar({
    avatarUnitId: member.avatar_unit_id,
    playerName,
    guildCode,
    size: 40,
    frameMap: frames
  })
  return (
    <span className="flex min-w-0 items-center gap-2 text-left">
      <img
        alt=""
        width={40}
        height={40}
        src={url}
        className="size-10 shrink-0 rounded-full border border-(--card-border) bg-(--bg-secondary) object-cover"
        onError={(e) => {
          const fallback = getUserAvatar(playerName, guildCode, 40)
          if (e.currentTarget.getAttribute('src') !== fallback)
            e.currentTarget.src = fallback
        }}
      />
      <span className="min-w-0 space-y-0.5">
        <span className="block text-sm font-semibold wrap-anywhere text-primary-wh40k">
          <MemberName value={member.display_name} fallback="Unknown" />
        </span>
        <span className="flex flex-wrap items-center gap-x-1 text-xs font-normal text-secondary-wh40k">
          {showRole && <Role member={member} />}
          {member.player_level != null && (
            <span>Lv. {member.player_level}</span>
          )}
          {!showRole && (
            <span className="font-semibold text-primary-wh40k underline decoration-(--primary) underline-offset-2">
              Details
            </span>
          )}
        </span>
      </span>
    </span>
  )
}

export function Role({ member }: { member: ExtendedMember }) {
  const Icon = member.role === 'leader' ? ShieldCheck : Shield
  return (
    <span className="inline-flex items-center gap-1">
      {member.role && member.role !== 'member' && (
        <Icon className="size-4 shrink-0 text-(--primary)" aria-hidden="true" />
      )}
      {member.role ? getRoleDisplayName(member.role) : 'Unknown'}
    </span>
  )
}
export function Claim({ member }: { member: ExtendedMember }) {
  const status = getApiKeyStatus(member)
  return (
    <span className="block text-xs text-secondary-wh40k">
      <span
        className={member.user_id ? '' : 'font-semibold text-primary-wh40k'}
      >
        {member.user_id ? 'Claimed' : 'Unclaimed'}
      </span>
      <span className="flex items-center gap-1">
        {status === 'invalid' ? (
          <ShieldAlert
            className="size-3.5 text-(--danger)"
            aria-hidden="true"
          />
        ) : (
          <KeyRound
            className={
              status === 'valid' ? 'size-3.5 text-(--success)' : 'size-3.5'
            }
            aria-hidden="true"
          />
        )}
        {status === 'valid'
          ? member.api_key_is_valid
            ? 'Key valid'
            : 'Key set'
          : status === 'invalid'
            ? 'Invalid key'
            : 'No key'}
      </span>
    </span>
  )
}

export function PlayerStats({
  member,
  directory: { selectedSeason, guildCode }
}: MemberRowProps) {
  if (!member.display_name) return null
  const params = new URLSearchParams({
    player: member.display_name,
    guild: member.guild_code || guildCode || ''
  })
  if (selectedSeason) params.set('season', selectedSeason)
  return (
    <Link
      href={'/player-stats?' + params.toString()}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-wh40k underline underline-offset-4 hover:decoration-(--primary)"
    >
      View player stats
      <ArrowUpRight aria-hidden="true" className="size-4" />
    </Link>
  )
}

export function Actions({
  member,
  directory: { canEditMember, onOpenAction, isAppAdmin, canInviteMember }
}: MemberRowProps) {
  if (canEditMember(member))
    return (
      <MemberActionsDropdown
        member={member}
        onAction={(action) => onOpenAction(member, action)}
        isAppAdmin={isAppAdmin}
      />
    )
  if (canInviteMember && !member.user_id)
    return (
      <button
        type="button"
        className="min-h-11 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
        onClick={() => onOpenAction(member, 'generateInviteCode')}
      >
        Invite
      </button>
    )
  return <span className="text-xs text-secondary-wh40k">No edit access</span>
}

export function Ready({
  member,
  directory: { tokenData, tokenDataLoading, tokenDataError },
  compact = false
}: MemberRowProps & { compact?: boolean }) {
  const usage = getTokenUsageSummary(member, tokenData)
  const bomb = getBombStatus(member, tokenData)
  if (!usage && !bomb) {
    return (
      <span className="block text-xs text-secondary-wh40k">
        {tokenDataLoading ? (
          'Checking availability…'
        ) : compact ? (
          tokenDataError ? (
            'Unavailable'
          ) : (
            'No data'
          )
        ) : tokenDataError ? (
          <>
            <span className="block">Availability unavailable</span>
            <span>Token data service error</span>
          </>
        ) : (
          'No report'
        )}
      </span>
    )
  }
  return (
    <span
      className={
        compact
          ? 'flex flex-wrap items-center gap-x-2.5 text-xs'
          : 'block text-xs'
      }
    >
      <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-primary-wh40k">
        {usage ? (
          <>
            <span aria-hidden="true" className="inline-flex gap-0.5">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={
                    'h-2.5 w-1.5 -skew-x-12 rounded-xs ' +
                    (usage.available >= n
                      ? 'bg-(--primary)'
                      : 'bg-(--card-border)')
                  }
                />
              ))}
            </span>
            {usage.available}/{usage.max} tokens
          </>
        ) : (
          'Tokens —'
        )}
      </span>
      <span className="block text-secondary-wh40k">
        {bomb ? (bomb.available ? 'Bomb ready' : 'No bomb') : 'Bomb —'}
      </span>
    </span>
  )
}

export function Best({
  member,
  directory: { bossPerformanceData, performanceError, performanceLoading }
}: MemberRowProps) {
  const best = strongest(bossPerformanceData[member.display_name ?? ''])
  return best ? (
    <span className="block min-w-24 text-xs text-secondary-wh40k">
      <strong
        className={
          'block w-fit rounded px-1 text-sm tabular-nums text-primary-wh40k ' +
          (best.player_vs_guild_avg > 0
            ? 'bg-[color-mix(in_srgb,var(--success)_15%,transparent)]'
            : best.player_vs_guild_avg < 0
              ? 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)]'
              : '')
        }
      >
        {formatPerformancePercent(best.player_vs_guild_avg)}
      </strong>
      {best.display_key || best.boss_name}
    </span>
  ) : (
    <span className="text-xs text-secondary-wh40k">
      {performanceLoading
        ? 'Loading…'
        : performanceError
          ? 'Unavailable'
          : 'No results'}
    </span>
  )
}

export function getBossPreferences(member: ExtendedMember) {
  const preferences = member.boss_preferences
  if (
    !preferences ||
    typeof preferences !== 'object' ||
    Array.isArray(preferences)
  ) {
    return []
  }

  return Object.entries(preferences).flatMap(([key, preference]) => {
    if (preference !== 'preferred' && preference !== 'avoid') return []
    const side = key.startsWith('side_')
    const boss = key.replace(/^(main_|side_)/, '')
    const separate = !!preferences[boss] && !!preferences['main_' + boss]
    return [
      {
        key,
        boss,
        preference,
        side,
        source:
          separate && !side
            ? key.startsWith('main_')
              ? 'Player'
              : 'Assignment'
            : null
      }
    ]
  })
}
