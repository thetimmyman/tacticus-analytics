'use client'

import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { formatDamage } from '@tacticus/app-core/formatters'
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

const PRIME_HATCH =
  'repeating-linear-gradient(-45deg, color-mix(in srgb, var(--accent) 42%, transparent) 0 4px, transparent 4px 8px)'

function TargetMeterRow({
  stage,
  name,
  avgDamage,
  maxDamage,
  vsClusterPercent,
  tone
}: {
  stage: string
  name: string
  avgDamage: number
  maxDamage: number
  vsClusterPercent?: number
  tone: 'boss' | 'prime'
}) {
  const ratio =
    maxDamage > 0
      ? Math.max(0, Math.min(100, (avgDamage / maxDamage) * 100))
      : 0
  const pct = Math.round(ratio)
  return (
    <div className="min-w-0 flex-1 space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <div className="flex min-w-0 items-baseline gap-1.5">
          {stage && (
            <span className="shrink-0 font-mono text-micro font-semibold uppercase tracking-[0.06em] text-secondary-wh40k">
              {stage}
            </span>
          )}
          <span className="text-sm font-semibold leading-snug wrap-anywhere text-primary-wh40k">
            {name}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-xs tabular-nums">
          <span className="font-semibold text-primary-wh40k">
            {`AVG ${formatDamage(avgDamage)}`}
          </span>
          <span className="text-secondary-wh40k">
            {`MAX ${formatDamage(maxDamage)}`}
          </span>
          <span className="font-bold text-primary-wh40k">{`${pct}%`}</span>
          {vsClusterPercent !== undefined && (
            <span
              className="rounded-sm border px-1 py-px text-micro font-semibold"
              style={{
                color:
                  vsClusterPercent > 0
                    ? 'var(--success)'
                    : vsClusterPercent < 0
                      ? 'var(--danger)'
                      : 'var(--text-secondary)',
                borderColor:
                  vsClusterPercent > 0
                    ? 'color-mix(in srgb, var(--success) 45%, var(--card-border))'
                    : vsClusterPercent < 0
                      ? 'color-mix(in srgb, var(--danger) 45%, var(--card-border))'
                      : 'var(--card-border)'
              }}
            >
              {`${vsClusterPercent > 0 ? '+' : ''}${Math.round(vsClusterPercent)}%`}
            </span>
          )}
        </div>
      </div>
      <div
        data-testid="progress-bar"
        role="progressbar"
        aria-label={`${stage ? stage + ' ' : ''}${name}`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full border border-(--card-border) bg-(--surface-well)"
      >
        <div
          className="h-full rounded-full transition-[width] duration-base"
          style={{
            width: `${ratio}%`,
            backgroundColor:
              tone === 'boss' ? 'var(--primary)' : 'var(--success)'
          }}
        />
      </div>
    </div>
  )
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
                className="flex items-center gap-2.5"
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
                <TargetMeterRow
                  stage={stage}
                  name={name}
                  avgDamage={target.avgDamage}
                  maxDamage={target.maxDamage}
                  vsClusterPercent={
                    hasCluster ? target.vsClusterPercent : undefined
                  }
                  tone={main ? 'boss' : 'prime'}
                />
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
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-micro uppercase tracking-[0.05em] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block size-2 rounded-[2px] bg-(--primary)"
                />
                Bosses{' '}
                {loopTokenData.reduce((sum, row) => sum + row.bossTokens, 0)}
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block size-2 rounded-[2px] border border-dashed border-(--accent)"
                  style={{ backgroundImage: PRIME_HATCH }}
                />
                Primes{' '}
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
          <ul className="space-y-3" aria-label="Tokens by lap">
            {[...loopTokenData]
              .sort((a, b) => b.actualLoop - a.actualLoop)
              .map((row) => {
                const bossPct = (row.bossTokens / maxTokens) * 100
                const primePct = (row.primeTokens / maxTokens) * 100
                return (
                  <li key={row.actualLoop} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-primary-wh40k">
                        {`Lap ${row.loop}`}
                      </span>
                      <span className="flex flex-wrap items-baseline gap-x-1.5 font-mono text-xs tabular-nums text-secondary-wh40k">
                        <span>{`Bosses ${row.bossTokens}`}</span>
                        <span aria-hidden="true">·</span>
                        <span>{`Primes ${row.primeTokens}`}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-primary-wh40k">
                          {`Total ${row.totalTokens}`}
                        </span>
                      </span>
                    </div>
                    <div
                      data-testid="stacked-progress-bar"
                      role="img"
                      aria-label={`Lap ${row.loop}: ${row.bossTokens} boss tokens, ${row.primeTokens} prime tokens, ${row.totalTokens} total`}
                      className="flex h-2.5 w-full overflow-hidden rounded-full border border-(--card-border) bg-(--surface-well)"
                    >
                      {row.bossTokens > 0 && (
                        <span
                          className="block h-full bg-(--primary)"
                          style={{ width: `${bossPct}%` }}
                          title={`Bosses: ${row.bossTokens}`}
                        />
                      )}
                      {row.primeTokens > 0 && (
                        <span
                          className="block h-full border-l border-(--card-bg)"
                          style={{
                            width: `${primePct}%`,
                            backgroundImage: PRIME_HATCH
                          }}
                          title={`Primes: ${row.primeTokens}`}
                        />
                      )}
                    </div>
                  </li>
                )
              })}
          </ul>
        )}
      </Panel>
    </div>
  )
}
