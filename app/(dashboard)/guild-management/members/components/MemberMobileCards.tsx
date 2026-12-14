'use client'

import { MobileCardList } from '@/app/components/ui/MobileCardList'
import { assignmentLabel, strongest } from './directory'
import { formatPerformancePercent } from './utils'
import { MemberTitle, Ready, type Frames } from './member-list-shared'
import { MemberRecord } from './MemberRecord'
import type { MemberListTableProps } from './MemberListTable'

export function MemberMobileCards({
  directory,
  frames,
  message
}: {
  directory: MemberListTableProps
  frames: Frames
  message: string
}) {
  const {
    members,
    guildCode = '',
    selectedSeason,
    sortConfig,
    bossPerformanceData,
    performanceLoading,
    performanceError
  } = directory
  const rows = members.map((member) => {
    const best = strongest(bossPerformanceData[member.display_name ?? ''])
    return {
      id: member.player_id,
      title: (
        <MemberTitle
          member={member}
          guildCode={guildCode}
          frames={frames}
          showRole
        />
      ),
      state: (
        <span
          className={
            member.user_id
              ? 'font-normal text-secondary-wh40k'
              : 'inline-block rounded-md border border-(--warning-border) bg-[color-mix(in_srgb,var(--warning)_12%,var(--card-bg))] px-1.5 py-1 text-primary-wh40k'
          }
        >
          {member.user_id ? 'Claimed' : 'Unclaimed'}
        </span>
      ),
      detail: (
        <span className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-secondary-wh40k">
          {selectedSeason && (
            <Ready member={member} directory={directory} compact />
          )}
          <span className="wrap-anywhere">{assignmentLabel(member)}</span>
          {sortConfig.column === 'performance' && selectedSeason && (
            <span className="w-full text-primary-wh40k">
              {best
                ? best.display_key +
                  ' · ' +
                  formatPerformancePercent(best.player_vs_guild_avg) +
                  ' vs guild'
                : performanceLoading
                  ? 'Loading results…'
                  : performanceError
                    ? 'Results unavailable'
                    : 'No boss results'}
            </span>
          )}
          {sortConfig.column === 'notes' && (
            <span className="line-clamp-2 w-full wrap-anywhere">
              {member.officer_notes || 'No officer notes'}
            </span>
          )}
        </span>
      ),
      expand: <MemberRecord member={member} directory={directory} mobile />
    }
  })
  return (
    <MobileCardList
      className="lg:hidden"
      items={rows}
      empty={
        <div className="p-6 text-center text-sm text-secondary-wh40k lg:hidden">
          {message}
        </div>
      }
    />
  )
}
