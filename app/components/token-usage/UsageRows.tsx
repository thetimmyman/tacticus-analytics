'use client'

import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { formatPercentage } from '@tacticus/app-core/formatters'

export function BreakdownRow({
  label,
  value,
  color = 'var(--accent)',
  percent,
  trailing
}: {
  label: ReactNode
  value: number
  color?: string
  percent: number
  trailing?: ReactNode
}) {
  return (
    <li className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-1 text-sm tabular-nums">
      <div className="min-w-0 font-medium wrap-anywhere">{label}</div>
      <div className="flex items-baseline justify-end gap-2 text-right">
        <strong>{value}</strong>
        <span className="min-w-12 text-xs text-secondary-wh40k">
          {trailing ?? formatPercentage(percent / 100, 0)}
        </span>
      </div>
      <div
        aria-hidden
        className="col-span-2 h-1.5 overflow-hidden rounded-full bg-(--hover-bg)"
      >
        <div
          className="h-full rounded-full"
          style={{
            width: Math.min(100, Math.max(0, percent)) + '%',
            backgroundColor: color
          }}
        />
      </div>
    </li>
  )
}

export function UsageRows<T>({
  items,
  limit = 6,
  children
}: {
  items: T[]
  limit?: number
  children: (items: T[]) => ReactNode
}) {
  const [expanded, toggle] = useState(false)
  const id = useId()
  return (
    <>
      {items.length > limit && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          className="mb-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-(--card-border) px-2 text-sm font-medium hover:bg-(--hover-bg)"
          onClick={() => toggle(!expanded)}
        >
          {expanded
            ? 'Show first ' + limit
            : 'Show all ' + items.length + ' players'}
          <ChevronDown
            size={16}
            aria-hidden
            className={expanded ? 'rotate-180' : ''}
          />
        </button>
      )}
      <div id={id}>{children(expanded ? items : items.slice(0, limit))}</div>
    </>
  )
}
