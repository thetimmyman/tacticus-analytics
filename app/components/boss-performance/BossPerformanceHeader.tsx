'use client'

import { BossMessageTrigger } from '@/app/components/ui/BossEasterEgg'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { formatDamage } from '@tacticus/app-core/formatters'
import { useBossHeaderStats } from '@/app/components/boss-performance/hooks/useBossPerformanceData'

export function BossPerformanceHeader() {
  return <BossPerformanceHeading {...useBossHeaderStats()} />
}

export function BossPerformanceHeading({
  bossName,
  bossSlug,
  level,
  averageDamage,
  sampleSize
}: Omit<ReturnType<typeof useBossHeaderStats>, 'sampleSize'> & {
  sampleSize?: number
}) {
  const portrait = Boolean(bossName && bossName !== 'TempBoss')
  return (
    <div className="flex items-center gap-2 rounded-xl border border-(--card-border) bg-linear-to-r from-[color-mix(in_srgb,var(--accent)_10%,var(--card-bg))] to-(--card-bg) px-(--kit-pad) py-1.5 shadow-sm sm:gap-4 sm:py-2.5">
      {portrait && (
        <BossPortrait
          bossName={bossName}
          lookupName={bossSlug}
          size="medium"
          lazy={false}
          variant="portrait"
          className="shrink-0 max-sm:h-12 max-sm:w-12"
        />
      )}
      <div className="flex min-w-0 grow flex-col justify-between sm:flex-row sm:items-center sm:gap-3">
        <h2 className="flex min-h-11 min-w-0 items-center text-base leading-tight font-semibold wrap-anywhere text-primary-wh40k sm:text-xl">
          <BossMessageTrigger>
            <span>
              {level} · {bossName}
            </span>
          </BossMessageTrigger>
        </h2>
        <div className="flex flex-wrap items-baseline gap-x-2 sm:grid sm:shrink-0 sm:grid-cols-[auto_auto] sm:items-center sm:text-right">
          <span className="block text-xs font-medium uppercase tracking-wide text-secondary-wh40k sm:col-start-2">
            Average Damage
          </span>
          <span className="block font-bold text-primary-wh40k tabular-nums sm:col-start-2 sm:text-2xl sm:leading-tight">
            {averageDamage === null ? '—' : formatDamage(averageDamage)}
          </span>
          {sampleSize !== undefined && (
            <span className="text-xs tabular-nums text-secondary-wh40k sm:col-start-1 sm:row-span-2 sm:row-start-1 sm:mr-2 sm:border-r sm:border-(--card-border) sm:pr-4">
              {sampleSize} scored {sampleSize === 1 ? 'hit' : 'hits'}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
