import { useId } from 'react'
import type { PlayerSeasonRankingRow } from '@/app/lib/calculations/experimental/player-season-rankings'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { scoreText, scoreTint } from './season-scores'

interface Props {
  player: PlayerSeasonRankingRow
  label: string
  guild: string
  seasons: string[]
  basis: string
  close: () => void
}
export function PlayerSeasons({
  player,
  label,
  guild,
  seasons,
  basis,
  close
}: Props) {
  const id = useId()
  const width = Math.max(
    1,
    ...seasons.map((s) => Math.abs(player.cellsBySeason[s] ?? 0))
  )
  const named = player.displayName !== player.playerId && !!player.displayName
  return (
    <ModalShell onClose={close} titleId={id} size="sm">
      <header className="pr-8">
        <h2 id={id} className="text-xl font-semibold wrap-anywhere">
          {label}
        </h2>
        <p className="text-sm text-secondary-wh40k">
          {basis} weighting · {player.seasonsPlayed} of {seasons.length} seasons
        </p>
      </header>
      <p className="my-3 flex items-center justify-between gap-2 rounded-lg bg-(--hover-bg) p-3 text-sm">
        Average
        <strong className="text-lg tabular-nums">
          {scoreText(player.avg)}
        </strong>
      </p>
      <ol className="divide-y divide-(--card-border) text-sm tabular-nums">
        {seasons.map((season) => {
          const n = player.cellsBySeason[season]
          const title = 'S' + season
          return (
            <li key={season} className="flex min-h-12 items-center gap-3">
              {named && n != null ? (
                <PlayerLink
                  playerName={player.displayName}
                  season={season}
                  guild={guild}
                  className="flex min-h-11 min-w-12 items-center font-semibold hover:underline"
                >
                  <span>
                    <span className="sr-only">Player report for </span>
                    {title}
                  </span>
                </PlayerLink>
              ) : (
                <span className="min-w-12 text-secondary-wh40k">{title}</span>
              )}
              <span
                className="relative h-2 flex-1 rounded-full bg-(--hover-bg)"
                aria-hidden
              >
                <span className="absolute top-1/2 left-1/2 h-4 w-px -translate-y-1/2 bg-(--text-secondary)" />
                {n != null && (
                  <span
                    className={
                      'absolute inset-y-0 rounded-full ' +
                      (n < 0
                        ? 'right-1/2 bg-orange-500'
                        : 'left-1/2 bg-emerald-500')
                    }
                    style={{ width: (50 * Math.abs(n)) / width + '%' }}
                  />
                )}
              </span>
              <span
                className="w-20 rounded-md px-1 py-1.5 text-center font-semibold"
                style={{ backgroundColor: scoreTint(n) }}
              >
                {scoreText(n)}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-xs text-secondary-wh40k">
        Zero marks the {basis === 'Target' ? 'target' : 'guild average'}. A dash
        means no score.
      </p>
    </ModalShell>
  )
}
