'use client'

import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  ProgressBar,
  StackedProgressBar
} from '@/app/components/visualizations/ProgressBar'
import {
  getRarityPrefix,
  normalizeRarity
} from '@tacticus/app-core/rarity-utils'
import { Panel } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { ReportStatus, type ReportState } from './ReportStatus'
import type {
  BossPerformanceSummary,
  LoopTokenEntry,
  PrimePerformanceSummary
} from '@/app/components/dashboard-summary/types'

interface PerformanceColumnsProps {
  targetState: ReportState
  retryTargets: () => void
  tokenState: ReportState
  retryTokens: () => void
  bossPerformance: BossPerformanceSummary[]
  primePerformance: PrimePerformanceSummary[]
  hasCluster: boolean
  loopTokenData: LoopTokenEntry[]
}

function TargetColumn({
  targets,
  hasCluster,
  kind,
  state
}: {
  targets: (BossPerformanceSummary | PrimePerformanceSummary)[]
  hasCluster: boolean
  kind: 'Boss' | 'Prime'
  state: ReportState
}) {
  return (
    <Panel
      title={kind + ' damage'}
      headingLevel={2}
      meta="Average hit as a share of the best hit"
    >
      {state !== 'ready' || !targets.length ? (
        <ReportStatus
          state={state}
          name={kind + ' hits'}
          empty={`No ${kind.toLowerCase()} hits`}
        />
      ) : (
        <ul className="space-y-3">
          {targets.map((target) => {
            const main = 'boss' in target
            const name = main ? getBossDisplayName(target.boss) : target.prime
            const rarity = normalizeRarity(target.rarity)
            const stage = `${rarity ? getRarityPrefix(rarity) : ''}${target.level}`
            return (
              <li
                className="flex items-start gap-2"
                key={`${stage}-${target.encounterId}-${name}`}
              >
                {main && (
                  <span aria-hidden className="shrink-0">
                    <BossPortrait
                      bossName={target.boss}
                      size="small"
                      variant="thumbnail"
                    />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <ProgressBar
                    label={stage + ' ' + name}
                    avgValue={target.avgDamage}
                    maxValue={target.maxDamage}
                    vsClusterPercent={
                      hasCluster ? target.vsClusterPercent : undefined
                    }
                    color={main ? 'blue' : 'green'}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

export function PerformanceColumns({
  targetState,
  retryTargets,
  tokenState,
  retryTokens,
  bossPerformance,
  primePerformance,
  hasCluster,
  loopTokenData
}: PerformanceColumnsProps) {
  const maxTokens = Math.max(...loopTokenData.map((row) => row.totalTokens), 1)
  return (
    <div className="grid grid-cols-1 items-start gap-(--kit-gap) md:grid-cols-2 xl:grid-cols-3">
      {targetState === 'failed' ? (
        <Panel className="md:col-span-2">
          <ReportStatus
            name="Target results"
            state={targetState}
            retry={retryTargets}
          />
        </Panel>
      ) : (
        <>
          <TargetColumn
            kind="Boss"
            hasCluster={hasCluster}
            targets={bossPerformance}
            state={targetState}
          />
          <TargetColumn
            kind="Prime"
            hasCluster={hasCluster}
            targets={primePerformance}
            state={targetState}
          />
        </>
      )}
      <Panel
        title="Tokens by lap"
        headingLevel={2}
        className="md:col-span-2 xl:col-span-1"
        meta={
          tokenState === 'ready' && loopTokenData.length > 0 ? (
            <span className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              <span>
                Bosses:{' '}
                {loopTokenData.reduce((sum, row) => sum + row.bossTokens, 0)}
              </span>
              <span>
                Primes:{' '}
                {loopTokenData.reduce((sum, row) => sum + row.primeTokens, 0)}
              </span>
              <strong className="text-primary-wh40k">
                Total:{' '}
                {loopTokenData.reduce((sum, row) => sum + row.totalTokens, 0)}
              </strong>
            </span>
          ) : (
            'Selected rarities'
          )
        }
      >
        {tokenState !== 'ready' || !loopTokenData.length ? (
          <ReportStatus
            state={tokenState}
            name="Lap tokens"
            retry={retryTokens}
            empty="No token counts for these rarities"
          />
        ) : (
          <div className="space-y-3">
            {[...loopTokenData]
              .sort((a, b) => b.actualLoop - a.actualLoop)
              .map((row) => (
                <StackedProgressBar
                  key={row.actualLoop}
                  label={`Lap ${row.loop}`}
                  segments={[
                    { label: 'Bosses', value: row.bossTokens, color: 'blue' },
                    { label: 'Primes', value: row.primeTokens, color: 'pink' }
                  ]}
                  total={maxTokens}
                  showLabels={false}
                />
              ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
