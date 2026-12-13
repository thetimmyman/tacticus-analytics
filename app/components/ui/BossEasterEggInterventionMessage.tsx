'use client'

import { useEffect, useState } from 'react'
import type {
  BossEasterEggConfig,
  BossIntervention
} from '@/app/lib/config/boss-easter-eggs'
import { BossEasterEggVisualEffectsPartOne } from './BossEasterEggVisualEffectsPartOne'
import { BossEasterEggVisualEffectsPartTwo } from './BossEasterEggVisualEffectsPartTwo'

// Scope the playful language and graphics to this notice. Report text,
// including fresh data that arrives during an effect, stays in React's care.
export function BossEasterEggInterventionMessage({
  config,
  currentIntervention,
  effect
}: {
  config: BossEasterEggConfig
  currentIntervention: BossIntervention
  effect?: BossEasterEggConfig['visualEffects'][number]
}) {
  const Icon = currentIntervention.icon
  const [animate, setAnimate] = useState(Boolean(effect))
  useEffect(() => {
    if (!effect) return
    const timer = setTimeout(() => setAnimate(false), effect.duration)
    return () => clearTimeout(timer)
  }, [effect])
  const term = 'Damage'
  const translation = config.translations.reduce(
    (text, entry) => text.replace(entry.original, entry.translation),
    term
  )
  return (
    <div
      className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--mobile-navigation-height)+env(safe-area-inset-bottom)+0.75rem)] z-20 mx-auto max-w-sm sm:right-4 sm:left-auto lg:bottom-4"
      role="status"
      aria-atomic="true"
    >
      <div className="relative isolate overflow-hidden rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) shadow-xl">
        {animate && effect && (
          <div
            className="absolute inset-0 -z-10 overflow-hidden opacity-20 [transform:translateZ(0)]"
            aria-hidden
          >
            <BossEasterEggVisualEffectsPartOne
              activeVisualEffect={effect.type}
            />
            <BossEasterEggVisualEffectsPartTwo
              activeVisualEffect={effect.type}
            />
          </div>
        )}
        <div className="flex items-start gap-3 p-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--accent)/15 text-primary-wh40k">
            <Icon aria-hidden className="size-5" />
          </div>
          <div className="min-w-0 space-y-1 wrap-anywhere text-primary-wh40k">
            <p className="font-mono text-xs font-bold tracking-wide">
              {config.titleOverride}
            </p>
            <p className="text-sm leading-snug">
              {currentIntervention.message}
            </p>
            {translation !== term && (
              <p className="text-xs text-secondary-wh40k">
                {term} → {translation}
              </p>
            )}
          </div>
        </div>
        <div
          aria-hidden
          className="flex flex-wrap justify-center gap-x-2 border-t border-(--card-border) px-3 py-1 font-mono text-xs wrap-anywhere text-secondary-wh40k"
        >
          {config.displayPattern.join(' ')}
        </div>
      </div>
    </div>
  )
}
