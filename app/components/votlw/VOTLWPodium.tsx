import { useId } from 'react'
import { ArrowUpRight, Medal } from 'lucide-react'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import type { PlayerPoints } from '@tacticus/app-core/votlw.types'
import { leadReason, pointCount, type SeasonContext } from './season-report'

function Insignia({ first }: { first: boolean }) {
  const id = useId()
  const [rim, sheen, shade] = first
    ? ['#f2b744', '#fff2bd', '#7b4114']
    : ['#91afca', '#eef9ff', '#3c5874']
  const metal = 'url(#' + id + '-metal)'
  const enamel = 'url(#' + id + '-enamel)'
  return (
    <svg
      aria-hidden
      viewBox="0 0 112 124"
      className="size-16 shrink-0 sm:size-24 xl:size-28"
    >
      <defs>
        <linearGradient id={id + '-metal'} x1="0" x2=".7" y1=".1" y2="1">
          <stop stopColor={sheen} />
          <stop offset=".33" stopColor={rim} />
          <stop offset=".55" stopColor={sheen} />
          <stop offset=".82" stopColor={rim} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <radialGradient id={id + '-enamel'} cx=".36" cy=".23" r=".84">
          <stop stopColor={first ? '#704126' : '#36495f'} />
          <stop offset=".7" stopColor="#151925" />
          <stop offset="1" stopColor="#080b14" />
        </radialGradient>
      </defs>
      <path
        d="M31 64 19 119 40 108 50 124 62 68 72 124 82 108 99 115 78 63Z"
        fill={first ? '#7f2331' : '#2b4562'}
      />
      <path
        d="m41 77-8 30m12-27-8 25m32-27 8 30m-4-30 8 26"
        stroke={rim}
        strokeWidth="2"
      />
      <path
        d="m56 1 13 13 18-3 3 17 17 7-8 16 8 16-17 7-3 17-18-3-13 14-13-14-18 3-3-17-17-7 8-16-8-16 17-7 3-17 18 3Z"
        fill={metal}
        stroke={shade}
      />
      <circle
        cx="56"
        cy="51"
        r="39"
        fill={enamel}
        stroke={shade}
        strokeWidth="2"
      />
      <circle
        cx="56"
        cy="51"
        r="35"
        fill="none"
        stroke={rim}
        strokeDasharray="1 3.58"
        strokeWidth="3"
      />
      <circle
        cx="56"
        cy="51"
        r="31"
        fill="none"
        stroke={sheen}
        strokeOpacity=".6"
      />
      <path
        d="m56 23 2 5 5 .3-4 3.7 1 5-4-3-4 3 1-5-4-3.7 5-.3Z"
        fill={metal}
      />
      <path
        d={
          first
            ? 'M45 40h22v3h-6v21h6v3H45v-3h6V43h-6Z'
            : 'M40 40h14v3h-3v21h3v3H40v-3h3V43h-3Zm18 0h14v3h-3v21h3v3H58v-3h3V43h-3Z'
        }
        fill={metal}
      />
      <path d="M42 70q14 9 28 0" stroke={rim} strokeWidth="2" fill="none" />
    </svg>
  )
}

export function VOTLWPodium({
  players,
  final,
  onScore,
  ...context
}: SeasonContext & {
  players: PlayerPoints[]
  final: boolean
  onScore: (name: string) => void
}) {
  if (!players.length) return null
  return (
    <section
      aria-label="Season leaders"
      className={
        'grid min-w-0 gap-(--kit-gap) ' +
        (players.length > 1 ? 'md:grid-cols-2' : '')
      }
    >
      {players.slice(0, 2).map((player, index) => {
        const first = index === 0
        const medals = player.awards
        return (
          <article
            key={player.displayName}
            className={
              'scheme-dark flex min-w-0 items-center gap-2 rounded-xl border bg-black bg-linear-to-br p-(--kit-pad) sm:gap-3 ' +
              (first
                ? 'border-amber-500/50 from-amber-950/75 via-[#171820] to-[#10121d]'
                : 'border-slate-500/60 from-slate-700/60 via-[#171c27] to-[#10121d]')
            }
          >
            <Insignia first={first} />
            <div className="min-w-0 flex-1">
              <h2
                className={
                  'text-xs font-bold tracking-wide uppercase ' +
                  (first ? 'text-amber-200' : 'text-sky-200')
                }
              >
                {first
                  ? final
                    ? 'Season winner'
                    : 'Season leader'
                  : final
                    ? 'Runner-up'
                    : 'Second place'}
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <PlayerLink
                  playerName={player.displayName}
                  {...context}
                  className="inline-flex min-h-11 min-w-11 items-center text-xl leading-tight font-bold wrap-anywhere text-slate-50 lg:text-2xl"
                />
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={
                    'Score for ' +
                    player.displayName +
                    ' · ' +
                    pointCount(player.totalPoints)
                  }
                  onClick={() => onScore(player.displayName)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg text-lg font-bold whitespace-nowrap text-slate-50 underline decoration-white/35 underline-offset-4 tabular-nums hover:decoration-white"
                >
                  {pointCount(player.totalPoints)}{' '}
                  <ArrowUpRight aria-hidden className="size-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-slate-200 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Medal aria-hidden className="size-4 text-amber-200" />
                  {medals.goldMedals} gold
                </span>
                <span>{medals.silverMedals} silver</span>
                <span>{medals.bronzeMedals} bronze</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">
                {first
                  ? leadReason(player, players[1])
                  : player.tokenCount +
                    (player.tokenCount === 1
                      ? ' battle token'
                      : ' battle tokens')}
              </p>
            </div>
          </article>
        )
      })}
    </section>
  )
}
