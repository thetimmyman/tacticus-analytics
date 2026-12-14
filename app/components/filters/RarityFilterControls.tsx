'use client'

import { useMemo } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import {
  Rarity,
  RARITY_HIERARCHY,
  getRarityConfig
} from '@tacticus/app-core/rarity-utils'

export interface RarityFilterControlsProps {
  availableRarities: Rarity[]
  selectedRarities: Rarity[]
  defaultRarities?: Rarity[]
  onChange?: (rarities: Rarity[]) => void
  onRarityChange?: (rarities: Rarity[]) => void
  onReset?: () => void
  counts?: Partial<Record<Rarity, number>>
  compact?: boolean
  className?: string
  hideIfSingle?: boolean
  label?: string
}

const raritySort = (rarities: Rarity[]) =>
  RARITY_HIERARCHY.filter((rarity) => rarities.includes(rarity))

const arrayEquals = (a: Rarity[], b: Rarity[]): boolean => {
  if (a.length !== b.length) return false
  return a.every((value, index) => value === b[index])
}

export function RarityFilterControls({
  availableRarities,
  selectedRarities,
  defaultRarities,
  onChange,
  onRarityChange,
  onReset,
  counts,
  compact = true,
  className = '',
  hideIfSingle = true,
  label = 'Rarity'
}: RarityFilterControlsProps) {
  const sortedAvailable = useMemo(
    () => raritySort(Array.from(new Set(availableRarities))),
    [availableRarities]
  )
  const normalizedSelected = useMemo(
    () => raritySort(Array.from(new Set(selectedRarities))),
    [selectedRarities]
  )
  const normalizedDefault = useMemo(() => {
    const baseDefaults =
      defaultRarities && defaultRarities.length > 0
        ? defaultRarities
        : availableRarities
    return raritySort(Array.from(new Set(baseDefaults)))
  }, [availableRarities, defaultRarities])

  if (sortedAvailable.length <= 1 && hideIfSingle) {
    return null
  }

  const pillSizeClasses = compact ? 'px-2 text-xs' : 'px-3 text-sm'

  const toggleRarity = (rarity: Rarity) => {
    const exists = normalizedSelected.includes(rarity)
    let next: Rarity[]

    if (exists) {
      next = normalizedSelected.filter((value) => value !== rarity)
    } else {
      next = raritySort([...normalizedSelected, rarity])
    }

    onChange?.(next)
    onRarityChange?.(next)
  }

  const handleReset = () => {
    onChange?.(normalizedDefault)
    onRarityChange?.(normalizedDefault)
    onReset?.()
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={`flex min-w-0 flex-wrap items-center gap-1.5 ${className}`}
    >
      <span className="mr-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k max-sm:basis-full">
        {label}
      </span>
      {sortedAvailable.map((rarity) => {
        const config = getRarityConfig(rarity)
        const isActive =
          normalizedSelected.length === 0 || normalizedSelected.includes(rarity)
        const count = counts?.[rarity]
        return (
          <button
            key={rarity}
            type="button"
            onClick={() => toggleRarity(rarity)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border font-semibold text-primary-wh40k transition-colors hover:bg-(--hover-bg) ${pillSizeClasses} ${isActive ? 'border-[color-mix(in_srgb,var(--primary)_65%,var(--card-border))] bg-(--card-bg) shadow-[inset_0_-2px_0_var(--primary)]' : 'border-(--card-border) bg-(--card-bg) text-secondary-wh40k hover:text-primary-wh40k'}`}
            aria-pressed={isActive}
            data-rarity={rarity}
          >
            {isActive ? (
              <Check aria-hidden size={13} strokeWidth={3} />
            ) : (
              <span
                aria-hidden
                className="mx-0.5 size-2 rounded-full ring-1 ring-(--card-border)"
                style={{ backgroundColor: config.color }}
              />
            )}
            {rarity}
            {typeof count === 'number' && (
              <span className="tabular-nums text-secondary-wh40k">{count}</span>
            )}
          </button>
        )
      })}
      {!arrayEquals(normalizedSelected, normalizedDefault) &&
        normalizedDefault.length > 0 && (
          <button
            type="button"
            onClick={handleReset}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg font-medium text-secondary-wh40k hover:bg-(--hover-bg) ${pillSizeClasses}`}
            aria-label="Reset rarity filters"
          >
            <RotateCcw aria-hidden size={14} />
            Reset
          </button>
        )}
      {normalizedSelected.length === 0 && normalizedDefault.length > 0 && (
        <span className="text-xs text-secondary-wh40k">Showing defaults</span>
      )}
    </div>
  )
}
