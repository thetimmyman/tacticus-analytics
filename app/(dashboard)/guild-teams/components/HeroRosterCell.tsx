'use client'

import { memo } from 'react'
import {
  StarDisplay,
  getStarsFromProgressionIndex
} from '@/app/components/StarDisplay'
import { RankIcon } from '@/app/(dashboard)/roster/components/RankIcon'
import { getRankIndexFromName } from '@/app/lib/tacticus/ranks'
import type { GuildTeamRosterEntry } from '../types'

export const HeroRosterCell = memo(function HeroRosterCell({
  data,
  compact,
  isMow
}: {
  data: GuildTeamRosterEntry | null
  isMow?: boolean
  compact?: boolean
}) {
  if (!data || data.stars == null)
    return (
      <span
        className={
          (compact ? 'min-h-11 sm:min-h-16' : 'min-h-16') +
          ' flex items-center justify-center text-xs text-secondary-wh40k'
        }
      >
        No data
      </span>
    )
  const {
    active_ability_level: active,
    passive_ability_level: passive,
    rank_name: rank
  } = data
  const rankIndex = getRankIndexFromName(rank)
  const progression = data.progression_index
  const stars =
    progression == null ? data.stars : getStarsFromProgressionIndex(progression)
  return (
    <div
      className={
        (compact ? 'min-h-11 sm:min-h-16' : 'min-h-16') +
        ' flex flex-col items-center justify-center gap-0.5 text-center text-xs tabular-nums'
      }
    >
      <span className="sr-only">
        {stars} stars. {isMow ? 'Machine of War' : (rank ?? 'Rank unavailable')}
        . {data.xp_level != null ? 'Level ' + data.xp_level + '. ' : ''}Active{' '}
        {active ?? 'unknown'}. Passive {passive ?? 'unknown'}.
      </span>
      <div
        aria-hidden
        className={
          (compact
            ? 'grid grid-cols-[auto_auto] gap-x-2 gap-y-0.5 sm:flex sm:flex-col sm:gap-1'
            : 'flex flex-col gap-1') + ' items-center'
        }
      >
        {progression != null && stars > 0 ? (
          <StarDisplay progressionIndex={progression} size="sm" />
        ) : (
          <span className="text-secondary-wh40k">{stars} stars</span>
        )}
        <div className="col-start-2 row-start-1 row-span-2 flex flex-wrap items-center justify-center gap-1.5 text-primary-wh40k">
          {!isMow &&
            rank &&
            (rankIndex == null ? (
              <span className="min-w-0 wrap-anywhere">{rank}</span>
            ) : (
              <span title={rank}>
                <RankIcon rank={rankIndex} size="sm" />
              </span>
            ))}
          {data.xp_level != null && <span>L{data.xp_level}</span>}
        </div>
        {(active != null || passive != null) && (
          <span className="whitespace-nowrap text-secondary-wh40k">
            A:{active ?? '—'} P:{passive ?? '—'}
          </span>
        )}
      </div>
    </div>
  )
})
