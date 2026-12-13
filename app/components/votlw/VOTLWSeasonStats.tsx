'use client'
import { Crosshair, Flame } from 'lucide-react'
import type { SeasonResults } from '@tacticus/app-core/votlw.types'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { formatNumber } from '@/app/lib/utils/number-format'
import type { SeasonContext } from './season-report'

export default function VOTLWSeasonStats({
  seasonAwards,
  ...context
}: SeasonContext & { seasonAwards: SeasonResults | null }) {
  const cards = [
    {
      title: 'DEATH DEALER',
      Icon: Crosshair,
      style: 'from-[#301b28] via-red-950/40 to-[#171721] border-red-800/60',
      tone: 'text-rose-200',
      row: seasonAwards?.topKiller,
      points: '3 pts',
      metric: 'finishing hits',
      empty: 'No finishing hits yet'
    },
    {
      title: 'DEMOLITION EXPERT',
      Icon: Flame,
      style:
        'from-[#352417] via-orange-950/40 to-[#171721] border-orange-800/60',
      tone: 'text-orange-200',
      row: seasonAwards?.bestBomber,
      points: '0.5 pts',
      metric: 'bomb damage',
      empty: 'No positive bombs yet'
    }
  ]
  return (
    <section
      aria-label="Season bonuses"
      className="grid min-w-0 gap-(--kit-gap) md:grid-cols-2"
    >
      {cards.map(({ title, Icon, style, tone, row, points, metric, empty }) => (
        <article
          key={title}
          className={
            'scheme-dark min-w-0 rounded-xl border bg-black bg-linear-to-r px-(--kit-pad) py-2.5 text-slate-50 ' +
            style
          }
        >
          <div
            className={
              'flex flex-wrap items-center justify-between gap-1 text-xs font-bold tracking-wide ' +
              tone
            }
          >
            <h3 className="inline-flex items-center gap-2">
              <Icon className="size-4" aria-hidden />
              {title}
            </h3>
            <span>{points}</span>
          </div>
          {row?.player ? (
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3">
              <PlayerLink
                {...context}
                playerName={row.player}
                className="inline-flex min-h-11 min-w-11 items-center text-base font-bold wrap-anywhere"
              />
              <p className="text-sm text-slate-200 tabular-nums">
                {formatNumber(row.value)}{' '}
                {metric === 'finishing hits' && row.value === 1
                  ? 'finishing hit'
                  : metric}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-300">{empty}</p>
          )}
        </article>
      ))}
    </section>
  )
}
