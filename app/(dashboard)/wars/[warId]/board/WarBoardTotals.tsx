import { ArrowDown, Info } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import {
  GUILD_MAX_TOKENS,
  WAR_ROSTER_SIZE,
  type SideTotals
} from './board-utils'

const number = new Intl.NumberFormat('en-US')
const average = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

function Totals({
  stats,
  opponent = false,
  failures
}: {
  stats: SideTotals
  opponent?: boolean
  failures: boolean
}) {
  const label = opponent ? 'Opponent' : 'Your guild'
  return (
    <div className="@container/side min-w-0 space-y-1.5">
      <h3 className="flex flex-wrap items-center justify-between gap-x-2 text-sm font-semibold">
        {label}
        {stats.participantCount > 0 && (
          <span className="text-xs font-medium text-secondary-wh40k">
            {stats.pctUsed}%<span className="max-[359px]:sr-only"> used</span>
          </span>
        )}
      </h3>
      {stats.participantCount === 0 ? (
        <p className="text-sm text-secondary-wh40k">No recorded players</p>
      ) : (
        <>
          <BarMeter
            ariaLabel={label + ' tokens used'}
            tone={opponent ? 'warning' : 'accent'}
            size="sm"
            value={stats.pctUsed}
            animate={false}
          />
          <dl className="space-y-0.5 text-sm tabular-nums @[25rem]/side:grid @[25rem]/side:grid-cols-5 @[25rem]/side:gap-2 @[25rem]/side:space-y-0">
            {[
              ['Tokens', stats.totalTokens + ' / ' + GUILD_MAX_TOKENS],
              ['Est. score', number.format(stats.totalScore)],
              ['Failed', failures ? number.format(stats.totalFailed) : '—'],
              ['Avg. tokens', average.format(stats.avgTokens)],
              ['Avg. points', average.format(stats.avgScore)]
            ].map(([title, value]) => (
              <div
                key={title}
                className="flex flex-wrap items-baseline justify-between gap-x-1 @[25rem]/side:block"
              >
                <dt className="text-xs text-secondary-wh40k">{title}</dt>
                <dd className="font-semibold @[25rem]/side:mt-1 @[25rem]/side:text-base">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  )
}

export function WarBoardTotals({
  guild,
  opponent,
  failures
}: {
  guild: SideTotals
  opponent: SideTotals
  failures: boolean
}) {
  const any = guild.participantCount + opponent.participantCount > 0
  return (
    <Panel>
      <div className="-mt-1 flex flex-wrap items-center justify-between gap-x-2">
        <h2 className="text-base font-semibold">Devastator’s War Board</h2>
        <a
          href="#war-zone-results"
          className="inline-flex min-h-11 items-center justify-center gap-1 rounded-md px-2 text-sm font-semibold text-(--accent) hover:underline"
        >
          Zones <ArrowDown className="size-4" aria-hidden="true" />
        </a>
      </div>
      {any ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 divide-x divide-(--card-border)">
            <div className="min-w-0 pr-2 sm:pr-5">
              <Totals stats={guild} failures={failures} />
            </div>
            <div className="min-w-0 pl-2 sm:pl-5">
              <Totals stats={opponent} failures={failures} opponent />
            </div>
          </div>
          <p className="text-xs text-secondary-wh40k">
            Averages use all {WAR_ROSTER_SIZE} roster slots per side.
          </p>
          <details className="group -mb-1 border-t border-(--card-border)">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium hover:underline">
              <Info aria-hidden="true" className="size-4 shrink-0" />
              <span>How contribution scores work</span>
              <ArrowDown
                aria-hidden="true"
                className="ml-auto size-4 shrink-0 group-open:rotate-180"
              />
            </summary>
            <p className="text-sm text-secondary-wh40k">
              This board estimates each player’s contribution by capping
              unusually high scores from zone captures. The official guild score
              includes bonuses. Each attack costs one token, even if it fails.
              Score bars compare each player with the top contribution across
              both sides.
            </p>
          </details>
          {!failures && (
            <p className="text-sm text-secondary-wh40k">
              Failed token counts are unavailable for this match.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          No player activity has synced for this match. Attacks and defenders
          will appear here as they sync.
        </p>
      )}
    </Panel>
  )
}
