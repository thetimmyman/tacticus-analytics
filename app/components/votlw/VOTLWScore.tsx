import { useId } from 'react'
import { Medal, Trophy } from 'lucide-react'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { formatNumber } from '@/app/lib/utils/number-format'
import {
  awardTime,
  pointCount,
  type RankedPlayer,
  type SeasonContext
} from './season-report'

export function VOTLWScore({
  entry,
  close,
  ...context
}: SeasonContext & { entry: RankedPlayer; close: () => void }) {
  const id = useId()
  const { player, rank } = entry
  const first = awardTime(player.firstTokenTime)
  const effective = player.tokenCount - player.crashes - player.sweeps
  const lines = new Map<string, number>()
  const events = player.breakdown.map((title) => {
    const occurrence = (lines.get(title) ?? 0) + 1
    lines.set(title, occurrence)
    const match = title.match(/^(.*) \(([\d.]+)pts?\)$/)
    return {
      key: title + '#' + occurrence,
      label: (match?.[1] ?? title)
        .replace('Side Boss ', 'Prime ')
        .replace('Top Killer', 'Death Dealer · Top Killer')
        .replace('Best Bomber', 'Demolition Expert · Best Bomber'),
      points: match?.[2]
    }
  })
  return (
    <ModalShell size="md" titleId={id} onClose={close} closeLabel="Close score">
      <header>
        <h2 className="text-lg font-bold" id={id}>
          Score breakdown
        </h2>
        {context.season && (
          <p className="text-sm text-secondary-wh40k">
            Season {context.season} · Rank #{rank}
          </p>
        )}
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-(--card-border) pb-2">
        <PlayerLink
          {...context}
          playerName={player.displayName}
          className="inline-flex min-h-11 min-w-11 items-center text-xl font-bold wrap-anywhere text-primary-wh40k"
        />
        <strong className="text-xl text-primary-wh40k tabular-nums">
          {pointCount(player.totalPoints)}
        </strong>
      </div>
      {events.length ? (
        <ul
          aria-label="Points earned"
          className="divide-y divide-(--card-border)"
        >
          {events.map((event) => {
            const Icon = event.label.match(/Gold|Silver|Bronze/)
              ? Medal
              : Trophy
            return (
              <li
                key={event.key}
                className="flex items-center justify-between gap-3 py-1.5 text-sm"
              >
                <span className="inline-flex min-w-0 items-center gap-2 font-medium wrap-anywhere">
                  <Icon
                    aria-hidden
                    className="size-4 shrink-0 text-(--accent)"
                  />
                  {event.label}
                </span>
                {event.points && (
                  <span className="font-bold tabular-nums">
                    +{event.points}
                    <span className="sr-only"> points</span>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          The individual awards are unavailable.
        </p>
      )}
      <div>
        <h3 className="font-semibold">Season activity</h3>
        <dl className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-(--bg-secondary) p-3 sm:grid-cols-3">
          {[
            [
              'Average hit',
              effective > 0 ? formatNumber(player.avgDamagePerHit) : '—'
            ],
            ['Battle tokens', player.tokenCount],
            ['One-shots', player.oneShots],
            ['Sweeps', player.sweeps],
            ['Bombs', player.bombsUsed],
            ['Zero hits', player.crashes]
          ].map(([label, count]) => (
            <div key={label}>
              <dt className="text-xs text-secondary-wh40k">{label}</dt>
              <dd className="text-sm font-bold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-secondary-wh40k">
          Average hit covers the season’s positive battles, excluding partial
          finishes. Stage medals use a separate qualifying average.
        </p>
        {first && (
          <p className="mt-2 text-sm text-secondary-wh40k">
            First battle · <time dateTime={player.firstTokenTime}>{first}</time>
          </p>
        )}
      </div>
    </ModalShell>
  )
}
