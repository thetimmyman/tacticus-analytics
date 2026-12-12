'use client'

import { useState } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import type { PlayerTokens } from './types'
import { UsageRows } from './UsageRows'

export function ProjectedPlayers({
  players,
  season,
  guild
}: {
  players: PlayerTokens[]
  season: string
  guild: string
}) {
  const [all, setAll] = useState(false)
  const rows = players
    .flatMap((p) =>
      p.projection
        ? [{ id: p.userId, name: p.displayName, ...p.projection }]
        : []
    )
    .sort(
      (a, b) =>
        Number(b.will_cap) - Number(a.will_cap) ||
        b.estimated_cap_waste - a.estimated_cap_waste ||
        b.tokens_now - a.tokens_now ||
        a.name.localeCompare(b.name)
    )
  const risk = rows.filter((row) => row.will_cap)
  const selected = all || !risk.length ? rows : risk
  return (
    <Panel
      id="usage-projections"
      tabIndex={-1}
      headingLevel={2}
      title="Player forecasts"
      meta={rows.length + ' of ' + players.length + ' players with projections'}
      footer={
        rows.length
          ? 'Ready is the current balance. End is the season-end estimate. Loss is the estimated number of missed refills. Guild estimates can include players without individual projections.'
          : undefined
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-secondary-wh40k">
          Only the guild forecast is available.
        </p>
      ) : (
        <>
          {risk.length > 0 && risk.length < rows.length && (
            <div
              className="no-transition mb-2 grid grid-cols-2 gap-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) p-1"
              role="group"
              aria-label="Player forecasts"
            >
              {[false, true].map((show) => (
                <button
                  type="button"
                  key={String(show)}
                  className={
                    'min-h-11 rounded-md px-1 text-sm font-medium ' +
                    (show === all
                      ? 'bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) text-on-cta-wh40k hover:filter-none'
                      : 'hover:bg-(--hover-bg)')
                  }
                  aria-pressed={show === all}
                  onClick={() => setAll(show)}
                >
                  {show
                    ? 'All (' + rows.length + ')'
                    : 'At risk (' + risk.length + ')'}
                </button>
              ))}
            </div>
          )}
          <UsageRows items={selected} limit={10}>
            {(items) => (
              <table className="w-full table-fixed text-right text-sm tabular-nums">
                <caption className="sr-only">
                  Token projections by player
                </caption>
                <thead className="text-xs text-secondary-wh40k">
                  <tr>
                    <th scope="col" className="py-2 text-left">
                      Player
                    </th>
                    <th scope="col" className="w-12 sm:w-24">
                      Ready
                    </th>
                    <th scope="col" className="w-12 sm:w-24">
                      End
                    </th>
                    <th scope="col" className="w-12 sm:w-24">
                      Loss
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--card-border)">
                  {items.map((row) => (
                    <tr key={row.id}>
                      <th
                        scope="row"
                        className="text-left font-medium wrap-anywhere"
                      >
                        <PlayerLink
                          playerName={row.name}
                          season={season}
                          guild={guild}
                          className="flex min-h-11 items-center py-1"
                        />
                      </th>
                      <td>{row.tokens_now}</td>
                      <td>{row.tokens_at_season_end}</td>
                      <td className="font-semibold">
                        {row.will_cap && (
                          <>
                            <span className="sr-only">Cap risk · </span>
                            <span
                              aria-hidden
                              className="mr-1 inline-block size-2 rounded-full bg-orange-500"
                            />
                          </>
                        )}
                        {row.estimated_cap_waste}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </UsageRows>
        </>
      )}
    </Panel>
  )
}
