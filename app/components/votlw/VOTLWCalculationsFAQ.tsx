'use client'

import { ChevronDown } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { stageAwards, pointCount, type tokenRule } from './season-report'

const questions = [
  [
    'Which stages qualify?',
    'Legendary and Mythic stages can earn points. Once a repeat run is recorded, the first repeated stage sets the lower limit. Earlier stages that only appeared once drop out.',
    'At least one player needs two qualifying hits on the main boss before anyone can win an award for the stage. Each prime also needs two qualifying hits from its winner.'
  ],
  [
    'Which finishing hits count?',
    'A one-shot from full health counts. A sweep finishes a weakened boss. It counts toward a medal average only when it reaches both the boss average and your own average, calculated without sweeps. If you have no other hits, only the boss average applies. A boss average must be available.',
    'For example, if the guild averages 90,000 damage and you average 110,000, a 100,000 sweep adds to your total damage. A 120,000 sweep also counts toward your medal average. Zero hits never count toward medals.'
  ],
  [
    'Why is a stage award blank?',
    'Most damage includes all positive main-boss hits, even sweeps. If the player with the highest total doesn’t qualify for a medal, nobody receives this award.',
    'Biggest hit goes to the highest single main-boss hit. A prime can have no winner even when main-boss medals are awarded.'
  ],
  [
    'How are ties decided?',
    'Equal points go to the player who spent more battle tokens, including sweeps and zero hits. The next tiebreak is the earlier first battle.',
    'Equal stage averages go to more qualifying hits, then the earlier first hit. Total damage ties use more hits, then the earlier first hit. For Biggest hit, the earlier hit wins.'
  ],
  [
    'Why do my averages differ?',
    'Average hit in the standings covers positive hits across the whole season, excluding sweeps. Stage medals use the qualifying hits on a single boss or prime. Machine Spirit divides all battle damage by every battle token, including sweeps and zero hits. It needs at least two battles.',
    'Rising Star compares average damage with the previous season. It needs at least two positive, non-sweep hits in each season. First and last tokens use battle times, excluding bombs.'
  ]
] as const

interface Props {
  offenderThreshold: number
  rule: ReturnType<typeof tokenRule>
  missingUsage?: boolean
}

export default function VOTLWCalculationsFAQ({
  offenderThreshold,
  rule,
  missingUsage
}: Props) {
  const cutoff =
    offenderThreshold +
    ' or more missed ' +
    (offenderThreshold === 1 ? 'token' : 'tokens')
  const rows = [
    ...stageAwards,
    {
      key: 'killer',
      label: 'Death Dealer',
      points: 3,
      metric: 'Most finishing hits'
    },
    {
      key: 'bomber',
      label: 'Demolition Expert',
      points: 0.5,
      metric: 'Highest bomb damage'
    }
  ]
  return (
    <div className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel
        title="How points add up"
        headingLevel={2}
        meta="Stage awards repeat for each qualifying stage. The two season bonuses cover all rarities."
        flush
      >
        <dl className="divide-y divide-(--card-border)">
          {rows.map(({ key, label, metric, points }) => (
            <div
              key={key}
              className={
                'flex flex-wrap items-center justify-between gap-1 px-(--kit-pad) py-2 text-sm ' +
                (key === 'killer' || key === 'bomber'
                  ? 'bg-(--bg-secondary)'
                  : '')
              }
            >
              <dt className="min-w-0 font-semibold">
                {label}
                <span className="block text-xs font-normal text-secondary-wh40k">
                  {metric}
                </span>
              </dt>
              <dd className="font-bold tabular-nums">{pointCount(points)}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-(--card-border) px-(--kit-pad) py-3 text-sm text-secondary-wh40k">
          Battlefield Honors recognize other achievements without adding points.
        </p>
      </Panel>
      <Panel
        title="Eligibility and ties"
        headingLevel={2}
        className="self-start"
      >
        <div className="space-y-2 text-sm">
          <h3 className="font-semibold">Guild token rule</h3>
          <p>
            {rule === 'off'
              ? 'This guild includes players regardless of missed tokens.'
              : missingUsage
                ? 'The season has ended, but some token totals are missing. Treat standings as provisional.'
                : rule === 'active'
                  ? 'Players with ' +
                    cutoff +
                    ' are excluded from stage awards.'
                  : rule === 'pending'
                    ? 'Players with ' +
                      cutoff +
                      ' will be excluded from stage awards once the season ends.'
                    : 'The season end is unknown. No cutoff applies until the end is confirmed.'}
          </p>
          {rule !== 'off' && (
            <p className="text-secondary-wh40k">
              Missed tokens are the season allowance minus tokens used. Season
              bonuses prefer eligible players. If none qualify for a bonus, it
              goes to the overall leader for that award.
            </p>
          )}
        </div>
        <div className="mt-3 divide-y divide-(--card-border) border-t border-(--card-border)">
          {questions.map(([title, first, last]) => (
            <details key={title} className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 py-1 text-sm font-semibold hover:underline [&::-webkit-details-marker]:hidden">
                {title}
                <ChevronDown
                  aria-hidden
                  className="size-4 shrink-0 group-open:rotate-180"
                />
              </summary>
              <div className="space-y-2 pb-3 text-sm leading-relaxed text-secondary-wh40k">
                <p>{first}</p>
                <p>{last}</p>
              </div>
            </details>
          ))}
        </div>
      </Panel>
    </div>
  )
}
