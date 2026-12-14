'use client'

import { useRef, type KeyboardEvent } from 'react'
import { cn } from './cn'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  /** Optional context appended after the visible label for assistive technology. */
  description?: string
  disabled?: boolean
  /** Tab semantics only: id of the panel this tab controls. */
  controls?: string
}

export interface SegmentedToggleProps<T extends string> {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Accessible name of the group. Required: a toggle without one is unlabeled. */
  label: string
  /**
   * `radio` (default) picks one setting. `tab` switches between views and
   * pairs with a `tabpanel`, whose `aria-labelledby` is the tab's id.
   */
  semantics?: 'radio' | 'tab'
  /** Ids of the buttons are `${idPrefix}-${value}`. Required for tab semantics. */
  idPrefix?: string
  disabled?: boolean
  className?: string
}

/**
 * Segmented control for a view or mode. One segment is in the tab order
 * (roving tabindex); arrow keys, Home and End move and select, skipping
 * disabled segments. The selected segment lifts onto the card surface with a
 * border, accent bottom indicator and bold label, so selection is never
 * carried by hue alone and never competes with the screen's primary CTA.
 * Segments are 44px high on phones.
 */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  label,
  semantics = 'radio',
  idPrefix,
  disabled = false,
  className
}: SegmentedToggleProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const isTab = semantics === 'tab'
  const enabled = options
    .map((option, index) => ({ option, index }))
    .filter(({ option }) => !disabled && !option.disabled)

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    if (enabled.length === 0) return
    const current = Math.max(
      0,
      enabled.findIndex(({ option }) => option.value === value)
    )
    let next: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (current + 1) % enabled.length
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (current - 1 + enabled.length) % enabled.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = enabled.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    const target = enabled[next]
    if (!target) return
    onChange(target.option.value)
    refs.current[target.index]?.focus()
  }

  return (
    <div
      role={isTab ? 'tablist' : 'radiogroup'}
      aria-label={label}
      aria-orientation={isTab ? 'horizontal' : undefined}
      aria-disabled={disabled || undefined}
      onKeyDown={move}
      className={cn(
        'inline-flex max-w-full gap-0.5 rounded-lg border border-(--card-border) bg-(--surface-well) p-0.5',
        className
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value
        const off = disabled || option.disabled
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            id={idPrefix ? `${idPrefix}-${option.value}` : undefined}
            type="button"
            role={isTab ? 'tab' : 'radio'}
            aria-checked={isTab ? undefined : selected}
            aria-selected={isTab ? selected : undefined}
            aria-controls={isTab ? option.controls : undefined}
            aria-label={
              option.description
                ? `${option.label} — ${option.description}`
                : undefined
            }
            tabIndex={selected && !off ? 0 : -1}
            disabled={off}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-h-11 min-w-0 flex-auto rounded-md border px-2 py-1 text-xs wrap-break-word transition-colors sm:min-h-9 sm:px-3 sm:pointer-coarse:min-h-11',
              'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary)',
              selected
                ? 'border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] bg-(--card-bg) font-bold text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'
                : 'border-transparent font-medium text-secondary-wh40k enabled:hover:text-primary-wh40k enabled:hover:inset-ring-1',
              off && 'cursor-not-allowed opacity-40'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
