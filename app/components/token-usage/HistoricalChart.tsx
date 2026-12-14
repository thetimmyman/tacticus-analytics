'use client'

import { memo } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import type { PlayerTokens } from './types'
import { UsageRows } from './UsageRows'

function HistoricalChart({
  players,
  season,
  guild,
  scope = 'All rarities'
}: {
  players: PlayerTokens[]
  season?: string
  guild?: string
  scope?: string
}) {
  const rows = players
    .flatMap((player) => {
      const mean = player.historicalAvg
      if (mean == null || !Number.isFinite(mean)) return []
      return [
        {
          player,
          mean,
          difference: Number((player.totalTokens - mean).toFixed(1))
        }
      ]
    })
    .sort(
      (a, b) =>
        b.mean - a.mean ||
        a.player.displayName.localeCompare(b.player.displayName)
    )
  const scale = Math.max(...rows.map((row) => Math.abs(row.difference)), 1)
  return (
    <Panel
      headingLevel={2}
      title="Five-season history"
      meta={scope + ' · ' + rows.length + ' of ' + players.length + ' players'}
      footer="The average requires at least one matching battle in each of the previous five seasons. The difference compares tokens used this season with that average."
    >
      {!rows.length ? (
        <p className="text-sm text-secondary-wh40k">
          No players have five matching seasons yet.
        </p>
      ) : (
        <UsageRows items={rows} limit={10}>
          {(items) => (
            <table className="w-full table-fixed text-right text-sm tabular-nums">
              <caption className="sr-only">
                Current season usage compared with the previous five seasons
              </caption>
              <thead className="border-b border-(--card-border) text-xs text-secondary-wh40k">
                <tr>
                  <th scope="col" className="py-2 text-left">
                    Player
                  </th>
                  <th scope="col" className="w-12 sm:w-24">
                    Avg.
                  </th>
                  <th scope="col" className="w-12 sm:w-24">
                    Used
                  </th>
                  <th scope="col" className="w-16 sm:w-1/3">
                    Change
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--card-border)">
                {items.map(({ player, mean, difference }) => (
                  <tr key={player.userId}>
                    <th
                      scope="row"
                      className="text-left font-medium wrap-anywhere"
                    >
                      <PlayerLink
                        playerName={player.displayName}
                        season={season}
                        guild={guild}
                        className="flex min-h-11 items-center py-1"
                      />
                    </th>
                    <td className="text-secondary-wh40k">{mean.toFixed(1)}</td>
                    <td className="font-semibold">{player.totalTokens}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1.5">
                        <div
                          aria-hidden
                          className="relative ml-3 hidden h-2 flex-1 rounded-full bg-(--hover-bg) sm:block"
                        >
                          <span className="absolute -inset-y-1 left-1/2 w-px bg-current" />
                          <span
                            className={
                              'absolute inset-y-0 rounded-full ' +
                              (difference < 0
                                ? 'right-1/2 bg-orange-500'
                                : 'left-1/2 bg-(--accent)')
                            }
                            style={{
                              width: (Math.abs(difference) * 50) / scale + '%'
                            }}
                          />
                        </div>
                        <span className="font-medium sm:w-14">
                          {difference === 0
                            ? '0'
                            : (difference > 0 ? '+' : '−') +
                              Math.abs(difference).toFixed(1)}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </UsageRows>
      )}
    </Panel>
  )
}
export default memo(HistoricalChart)
