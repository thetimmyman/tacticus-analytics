import { Panel, Stat } from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import type { GuildSummary } from '../_types'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
function Rate({
  count,
  value,
  defense = false
}: {
  count: number
  value: number
  defense?: boolean
}) {
  const label = defense ? 'defenses' : 'attacks'
  return (
    <div className="min-w-0 space-y-1">
      {count === 0 ? (
        <p className="text-sm font-medium">
          {defense ? 'No defenses' : 'No attacks'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-1">
            <span className="text-xs text-secondary-wh40k">
              {number.format(count)}{' '}
              {count === 1 ? (defense ? 'defense' : 'attack') : label}
            </span>
            <span className="text-sm font-semibold tabular-nums">
              {number.format(value)}% {defense ? 'held' : 'captured'}
            </span>
          </div>
          <BarMeter
            ariaLabel={defense ? 'Hold rate' : 'Capture rate'}
            size="sm"
            value={value}
            tone={defense ? 'success' : 'accent'}
            animate={false}
          />
        </>
      )}
    </div>
  )
}
export default function GuildSummaryCard({
  summary
}: {
  summary: GuildSummary
}) {
  return (
    <Panel title={summary.guildName} headingLevel={2}>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Points" value={number.format(summary.totalScore)} />
          <Stat
            label="Perfect hits"
            value={number.format(summary.perfectHits)}
          />
          <Stat label="Conceded" value={number.format(summary.totalConceded)} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Rate count={summary.totalAttacks} value={summary.winRate} />
          <Rate
            count={summary.totalDefenses}
            value={summary.holdRate}
            defense
          />
        </div>
        <p className="text-xs text-secondary-wh40k">
          Player points include recorded zone bonuses. The War Board caps large
          capture bonuses to estimate contributions.
        </p>
      </div>
    </Panel>
  )
}
