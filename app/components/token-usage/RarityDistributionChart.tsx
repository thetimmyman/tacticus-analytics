'use client'

import { memo } from 'react'
import { Panel } from '@tacticus/ui-kit'
import type { Rarity } from '@/app/lib/config'
import { levels, scopeLabel } from './player-usage'
import type { PlayerTokens } from './types'
import { BreakdownRow } from './UsageRows'

function RarityDistributionChart({
  players,
  rarities = []
}: {
  players: PlayerTokens[]
  rarities?: Rarity[]
}) {
  const rows = levels
    .filter(({ name }) => !rarities.length || rarities.includes(name))
    .map((level) => ({
      ...level,
      count: players.reduce((sum, p) => sum + p.tokensByRarity[level.key], 0)
    }))
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  return (
    <Panel
      title="Tokens by rarity"
      headingLevel={2}
      meta={scopeLabel(rarities) + ' · ' + total + ' used'}
    >
      <ul className="space-y-1">
        {rows.map(({ name, count, color }) => (
          <BreakdownRow
            key={name}
            label={name}
            value={count}
            color={color}
            percent={total ? (count / total) * 100 : 0}
            trailing={total ? undefined : '—'}
          />
        ))}
      </ul>
    </Panel>
  )
}
export default memo(RarityDistributionChart)
