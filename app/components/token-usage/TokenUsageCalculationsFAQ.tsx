import { memo } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { ChevronDown } from 'lucide-react'
import {
  MAX_POSSIBLE_HARD_CAP,
  TOKEN_AVAILABLE_CAP,
  TOKEN_REGEN_SECONDS
} from '@/app/lib/calculations/token-burn'
const hours = TOKEN_REGEN_SECONDS / 3600
const questions = [
  [
    'What counts as a token used?',
    'Each recorded raid battle costs one token. Boss and prime attacks both count. The guild total covers the entire season. Change battle rarities under Player usage to narrow the player list, boss and rarity breakdowns, history and recap.'
  ],
  [
    'When will the next token be ready?',
    'One token refills every ' +
      hours +
      ' hours until the player reaches the cap of ' +
      TOKEN_AVAILABLE_CAP +
      '. The average refill time excludes players at the cap and players with no recorded timer. Balances may be live, estimated or saved. A dash means a value is unavailable.'
  ],
  [
    'How far behind pace is a player?',
    'Take the highest total of used and ready tokens in the guild, up to ' +
      MAX_POSSIBLE_HARD_CAP +
      '. Subtract the player’s used tokens, ready tokens and progress toward the next refill. Round the gap down to a whole number, with a minimum of zero. A missing balance leaves the gap unknown.'
  ],
  [
    'What does overcapped mean?',
    'Each full ' +
      hours +
      ' hours accumulated at the cap costs one possible refill. A player who spent 18 hours at the cap has one overcapped token. The pace gap measures a different thing and can be smaller or larger.'
  ],
  [
    'How are battle averages calculated?',
    'Damage per token divides total damage by the number of matching battles. Tokens per loop uses only loops where the player fought. Both calculations use the battle log, which can update separately from season totals.'
  ],
  [
    'Who appears in five-season history?',
    'A player needs a matching battle in each of the five seasons before the selected season. Divide tokens used in those five seasons by five. A positive change means more tokens used this season. A season in progress may still be below that average.'
  ]
]
function TokenUsageCalculationsFAQ() {
  return (
    <Panel
      title="Usage guide"
      headingLevel={2}
      flush
      footer={
        <>
          Guild Raid availability was inspired by{' '}
          <a
            className="inline-flex min-h-11 items-center underline underline-offset-2"
            href="https://github.com/sigubrat/Homina"
            target="_blank"
            rel="noopener noreferrer"
          >
            Homina by Djaff
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          .
        </>
      }
    >
      <div className="divide-y divide-(--card-border) px-(--kit-pad) text-sm">
        {questions.map(([q, answer]) => (
          <details key={q} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2 font-medium hover:underline">
              {q}
              <ChevronDown
                aria-hidden
                size={16}
                className="shrink-0 group-open:rotate-180"
              />
            </summary>
            <p className="max-w-prose pb-3 leading-relaxed text-secondary-wh40k">
              {answer}
            </p>
          </details>
        ))}
      </div>
    </Panel>
  )
}
export default memo(TokenUsageCalculationsFAQ)
