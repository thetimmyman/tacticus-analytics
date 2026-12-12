'use client'

import { memo } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { BreakdownRow } from './UsageRows'
import type { PlayerTokens, TotalStats } from './types'
function TokenUsageStats({
  players,
  totalStats
}: {
  players: PlayerTokens[]
  totalStats: TotalStats
}) {
  const counts = [
    {
      label: '28+ tokens',
      count: players.filter((p) => p.totalTokens >= 28).length
    },
    {
      label: '20–27 tokens',
      count: players.filter((p) => p.totalTokens >= 20 && p.totalTokens < 28)
        .length
    },
    {
      label: 'Under 20 tokens',
      count: players.filter((p) => p.totalTokens < 20).length
    }
  ]
  const active = players.filter((p) => p.totalTokens > 0).length
  return (
    <Panel
      headingLevel={2}
      title="Participation"
      meta={'Full season · ' + players.length + ' players'}
    >
      <dl className="mb-2 grid grid-cols-2 gap-2 text-xs text-secondary-wh40k">
        {[
          ['Spent tokens', active + ' of ' + players.length],
          [
            'Tokens per player',
            players.length ? totalStats.averageUsage.toFixed(1) : '—'
          ]
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="text-xl font-bold text-primary-wh40k tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-1">
        {counts.map(({ label, count }) => (
          <BreakdownRow
            key={label}
            label={label}
            value={count}
            percent={players.length ? (count / players.length) * 100 : 0}
          />
        ))}
      </ul>
    </Panel>
  )
}
export default memo(TokenUsageStats)
