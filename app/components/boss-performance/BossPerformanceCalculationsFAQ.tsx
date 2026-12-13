import { ChevronDown, Info } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'

const notes = [
  [
    'Scored main hits',
    'Main damage uses positive hits. A finish for less than the boss’s full health is excluded when full health is known. Defeating a full-health boss in one hit still counts.'
  ],
  [
    'Average damage',
    'The guild average divides the sum of scored main damage by the number of scored main hits. A player with three scored hits contributes three values. The leading total and strongest hit use that same group of hits.'
  ],
  [
    'Tokens spent',
    'Every battle uses one token, including a finish or a zero-damage attempt. Main and prime tokens are counted separately. The percentages show their shares of all tokens at this stage.'
  ],
  [
    'Prime battles',
    'Prime damage includes every positive hit on that prime, including finishes. The individual prime rankings count positive hits. The combined rankings count all prime tokens for each listed player.'
  ],
  [
    'Laps and distributions',
    'A lap appears when it has a scored main hit. Its token count includes all main attempts in that lap. The median is the middle damage value. The middle half of hits falls between the lower and upper quartiles.'
  ]
] as const

export function BossPerformanceCalculationsFAQ() {
  return (
    <Panel as="div" flush>
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-(--kit-pad) py-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-offset-[-3px] [&::-webkit-details-marker]:hidden">
          <Info aria-hidden className="size-4 shrink-0 text-(--accent)" />
          How damage and tokens count
          <ChevronDown
            aria-hidden
            className="ml-auto size-4 shrink-0 group-open:rotate-180"
          />
        </summary>
        <dl className="grid gap-4 border-t border-(--card-border) p-(--kit-pad) text-sm md:grid-cols-2">
          {notes.map(([term, definition]) => (
            <div key={term}>
              <dt className="font-semibold text-primary-wh40k">{term}</dt>
              <dd className="mt-1 max-w-prose leading-relaxed text-secondary-wh40k">
                {definition}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </Panel>
  )
}
