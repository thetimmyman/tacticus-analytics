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
  averageDamage
}: ReturnType<typeof useBossHeaderStats>) {
  const portrait = Boolean(bossName && bossName !== 'TempBoss')
  return (
    <div className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-10 flex items-center gap-2 rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) px-(--kit-pad) py-1.5 shadow-sm sm:gap-4 sm:py-2.5">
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
        <div className="flex shrink-0 flex-wrap items-baseline gap-2 sm:block sm:text-right">
          <span className="block text-xs text-secondary-wh40k">
            Average Damage
          </span>
          <span className="block font-bold text-primary-wh40k tabular-nums sm:text-lg">
            {formatDamage(averageDamage)}
          </span>
        </div>
      </div>
    </div>
  )
}
