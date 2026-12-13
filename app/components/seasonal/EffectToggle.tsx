import { Switch } from '@tacticus/ui-kit'
import type { LucideIcon } from 'lucide-react'

export interface EffectProps {
  variant?: 'full' | 'compact' | 'icon'
  className?: string
}

export function EffectToggle({
  label,
  active,
  toggle,
  icon: Icon,
  description,
  variant = 'full',
  className = '',
  shortLabel,
  title
}: EffectProps & {
  label: string
  active: boolean
  toggle: () => void
  icon: LucideIcon
  description?: string
  shortLabel?: string
  title?: string
}) {
  if (variant !== 'full') {
    return (
      <button
        type="button"
        onClick={toggle}
        title={title}
        aria-label={variant === 'icon' ? title : undefined}
        aria-pressed={active}
        className={
          'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-2 text-sm text-primary-wh40k hover:bg-(--hover-bg) aria-pressed:border-(--accent) aria-pressed:bg-(--accent)/15 ' +
          className
        }
      >
        <Icon aria-hidden className="size-5" />
        {variant === 'compact' && shortLabel}
      </button>
    )
  }

  return (
    <label
      className={
        'flex min-h-11 cursor-pointer items-center gap-2 py-1 text-sm text-primary-wh40k ' +
        className
      }
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 grow font-medium">
        {label}
        {description && (
          <span className="mt-0.5 block text-xs font-normal text-secondary-wh40k">
            {description}
          </span>
        )}
      </span>
      <Switch
        checked={active}
        onCheckedChange={toggle}
        aria-label={label}
        className="shrink-0 scroll-my-4 aria-[checked=false]:bg-(--card-bg) aria-[checked=false]:inset-ring-1 aria-[checked=false]:inset-ring-(--text-secondary) aria-[checked=false]:[&>span]:bg-(--text-secondary) aria-checked:[&>span]:bg-(--on-accent)"
      />
    </label>
  )
}
