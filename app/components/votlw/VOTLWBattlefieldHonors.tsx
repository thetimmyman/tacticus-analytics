'use client'
import { Clock3, Flag, Flame, Gauge, Target, TrendingUp } from 'lucide-react'
import type { SeasonResults } from '@tacticus/app-core/votlw.types'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import { formatNumber } from '@/app/lib/utils/number-format'
import { awardTime, type SeasonContext } from './season-report'
const percent = new Intl.NumberFormat('en-US', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 2
})

export default function VOTLWBattlefieldHonors({
  seasonAwards,
  improvementUnavailable,
  ...context
}: SeasonContext & {
  seasonAwards: SeasonResults | null
  improvementUnavailable?: boolean
}) {
  const records = seasonAwards
  const near = records?.almostHadHim
  const cards = [
    {
      Icon: TrendingUp,
      title: 'Rising Star',
      note: 'Change in average hit since the previous season',
      name: records?.mostImproved.player,
      value: records
        ? percent.format(records.mostImproved.improvementPct) + '%'
        : null,
      unavailable: improvementUnavailable
    },
    {
      Icon: Target,
      title: 'So Close',
      note: 'Least HP left after a battle',
      name: near?.player,
      value: near
        ? [near.boss, formatNumber(near.hpLeft) + ' HP left']
            .filter(Boolean)
            .join(' · ')
        : null
    },
    {
      Icon: Gauge,
      title: 'Machine Spirit',
      note: 'Most damage per battle token over at least two battles, including finishes and zero hits',
      name: records?.tokenEfficiency.player,
      value: records
        ? formatNumber(records.tokenEfficiency.ratio) + ' per token'
        : null
    },
    {
      Icon: Clock3,
      title: 'Lightning Strike',
      note: 'First Token Used',
      name: records?.firstToken.player,
      value: awardTime(records?.firstToken.time)
    },
    {
      Icon: Flag,
      title: 'Iron Resolve',
      note: 'Last Token Used',
      name: records?.lastToken.player,
      value: awardTime(records?.lastToken.time)
    },
    {
      Icon: Flame,
      title: 'Melta Malfunction',
      note: 'Smallest positive bomb hit',
      name: records?.worstBomb?.player,
      value: records?.worstBomb
        ? formatNumber(records.worstBomb.value) + ' damage'
        : null
    }
  ]
  return (
    <section className="scheme-dark min-w-0 rounded-xl border border-slate-700 bg-black bg-linear-to-br from-[#171e30] to-[#0d111b] p-(--kit-pad) text-slate-50">
      <h2 className="text-lg font-bold">Battlefield Honors</h2>
      <p className="text-sm text-slate-300">
        Season highlights. These honors add no points to the standings.
      </p>
      <div className="mt-3 grid min-w-0 gap-(--kit-gap) sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ Icon, title, note, name, value, unavailable }) => (
          <article
            className="min-w-0 rounded-lg border border-slate-700 bg-white/4 p-3"
            key={title}
          >
            <h3 className="flex items-center gap-2 text-sm font-semibold text-sky-200">
              <Icon className="size-4" aria-hidden />
              {title}
            </h3>
            {name && !unavailable ? (
              <>
                <PlayerLink
                  {...context}
                  playerName={name}
                  className="inline-flex min-h-11 min-w-11 max-w-full items-center font-bold wrap-anywhere"
                />
                <p className="text-sm font-semibold tabular-nums">
                  {value ?? 'Time unavailable'}
                </p>
              </>
            ) : (
              <p className="my-2 text-sm text-slate-300">
                {unavailable ? 'Unavailable' : 'No result yet'}
              </p>
            )}
            <p className="mt-0.5 text-xs text-slate-300">{note}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
