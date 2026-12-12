'use client'

import { memo } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { Layers } from 'lucide-react'
import { BossLink } from '@/app/components/ui/BossLink'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import type { BossTokenData } from './types'
import { BreakdownRow } from './UsageRows'

function BossDistributionChart({
  bossDistribution,
  season,
  scope = 'All rarities'
}: {
  bossDistribution: BossTokenData[]
  season?: string
  scope?: string
}) {
  const total = bossDistribution.reduce((sum, boss) => sum + boss.tokenCount, 0)
  return (
    <Panel
      title="Tokens by boss"
      headingLevel={2}
      meta={scope + ' · ' + total + ' used'}
    >
      {!total ? (
        <p className="text-sm text-secondary-wh40k">
          No battles match these rarities.
        </p>
      ) : (
        <ul className="space-y-1">
          {bossDistribution.map(
            ({ bossName, tokenCount, percentage, color }) => (
              <BreakdownRow
                key={bossName}
                label={
                  bossName === 'Primes' || bossName === 'Unknown' ? (
                    <span className="flex min-h-11 items-center gap-2">
                      <Layers
                        size={24}
                        aria-hidden
                        className="mx-1 text-secondary-wh40k"
                      />
                      {bossName}
                    </span>
                  ) : (
                    <BossLink
                      bossName={bossName}
                      season={season}
                      showPortrait
                      className="flex min-h-11 items-center"
                    >
                      {getBossDisplayName(bossName.replace(/^[LM]\d+\s+/, ''))}
                    </BossLink>
                  )
                }
                value={tokenCount}
                color={color}
                percent={percentage}
              />
            )
          )}
        </ul>
      )}
    </Panel>
  )
}
export default memo(BossDistributionChart)
