'use client'

import { memo } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import type { PlayerTokens } from './types'
import { rankUsage } from './player-usage'
import { BreakdownRow, UsageRows } from './UsageRows'

function BurnedTokensChart({
  players,
  season,
  guild
}: {
  players: PlayerTokens[]
  season?: string
  guild?: string
}) {
  const measured = rankUsage(players, 'behind', false).filter(
    (row) => row.value != null
  )
  const gaps = measured.filter(({ value }) => value != null && value > 0)
  const maximum = gaps[0]?.value ?? 1
  return (
    <Panel
      title="Behind pace"
      headingLevel={2}
      meta={
        measured.length + ' of ' + players.length + ' measured · Full season'
      }
      footer="The gap includes refill progress. Overcapped tokens count only full cycles spent at the cap."
    >
      {!measured.length ? (
        <p className="text-sm text-secondary-wh40k">
          No pace data for this season.
        </p>
      ) : !gaps.length ? (
        <p className="text-sm">All measured players are on pace.</p>
      ) : (
        <UsageRows items={gaps}>
          {(items) => (
            <ul className="space-y-1">
              {items.map(({ player, value }) => (
                <BreakdownRow
                  key={player.userId}
                  label={
                    <PlayerLink
                      playerName={player.displayName}
                      season={season}
                      guild={guild}
                      className="flex min-h-11 items-center"
                    />
                  }
                  value={value ?? 0}
                  percent={(100 * (value ?? 0)) / maximum}
                  trailing={value === 1 ? 'token' : 'tokens'}
                />
              ))}
            </ul>
          )}
        </UsageRows>
      )}
    </Panel>
  )
}
export default memo(BurnedTokensChart)
