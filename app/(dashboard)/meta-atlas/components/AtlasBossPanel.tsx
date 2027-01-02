'use client'
import type { ReactNode } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { normalizeBossKey } from '@/app/lib/utils/bossNames'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'

export const bossPanelId = (bossType: string, stage: string) =>
  `boss-${normalizeBossKey(bossType) || bossType.toLowerCase()}-${stage.toLowerCase()}`

export function AtlasBossPanel({
  bossType,
  bossName,
  stage,
  children,
  summary
}: {
  bossType: string
  bossName: string
  stage: string
  summary?: ReactNode
  children: ReactNode
}) {
  return (
    <Panel
      as="article"
      flush
      className="scroll-mt-20"
      tabIndex={-1}
      data-boss-stage={stage}
      data-boss-type={bossType}
      id={bossPanelId(bossType, stage)}
    >
      <div className="flex min-w-0 items-center gap-2 border-b border-(--card-border) bg-(--hover-bg) px-(--kit-pad) py-2">
        <span className="shrink-0 rounded-md border border-(--card-border) bg-(--card-bg) px-2 py-1 text-sm font-bold text-(--accent)">
          {stage}
        </span>
        <BossPortrait
          bossName={bossName}
          lookupName={bossType}
          size="small"
          variant="icon"
          className="shrink-0"
        />
        <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
          <h2 className="min-w-0 text-base font-bold tracking-tight wrap-anywhere text-primary-wh40k">
            {getBossDisplayName(bossName)}
          </h2>
          {summary && (
            <p className="text-xs wrap-anywhere text-secondary-wh40k">
              {summary}
            </p>
          )}
        </div>
      </div>
      {children}
    </Panel>
  )
}
