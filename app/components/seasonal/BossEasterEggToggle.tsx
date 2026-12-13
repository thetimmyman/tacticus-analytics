'use client'
import { Skull } from 'lucide-react'
import { useBossEasterEgg } from './BossEasterEggProvider'
import { EffectToggle, type EffectProps } from './EffectToggle'

export function BossEasterEggToggle({
  variant = 'full',
  className = ''
}: EffectProps) {
  const { isBossEasterEggEnabled: active, toggleBossEasterEgg } =
    useBossEasterEgg()
  return (
    <EffectToggle
      active={active}
      toggle={toggleBossEasterEgg}
      label="Boss Easter Eggs"
      description="Show occasional boss messages and glitch effects on this device."
      title={active ? 'Disable Boss Easter Eggs' : 'Enable Boss Easter Eggs'}
      shortLabel={active ? 'Easter Eggs On' : 'Enable Easter Eggs'}
      icon={Skull}
      variant={variant}
      className={
        variant === 'full'
          ? 'rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 ' +
            className
          : className
      }
    />
  )
}
