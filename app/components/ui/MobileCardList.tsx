'use client'

/**
 * Shared phone card list: one card per row, complete title on its own line.
 * A card is a link when `href` is set. A row with `expand` is a collapsed record
 * row: one disclosure button, and `expand` plus `action` open in place. Only
 * that button toggles, the open set is keyed by item id so a refetch keeps it,
 * and `expand` does not combine with `href`.
 */

import Link from 'next/link'
import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

export interface MobileCardListItem {
  id: string
  /** Complete title. It wraps; it is not ellipsised. */
  title: ReactNode
  /** Short state line. Carries meaning without relying on colour alone. */
  state?: ReactNode
  /** Supporting detail, shown under the title. */
  detail?: ReactNode
  /** Metadata row — counts, sources, timestamps. */
  meta?: ReactNode[]
  /** Trailing control. A linked card cannot nest a control, so it sits below the link. */
  action?: ReactNode
  /** When set, the whole card becomes a link. */
  href?: string
  /**
   * Remaining fields, shown in place when the row is opened. Makes the row a
   * collapsed record row with the `action` moved inside the opened panel.
   */
  expand?: ReactNode
}

export interface MobileCardListProps {
  items: MobileCardListItem[]
  /** Rendered when `items` is empty. Pass the state the page actually observed. */
  empty?: ReactNode
  className?: string
}

export function MobileCardList({
  items,
  empty,
  className = ''
}: MobileCardListProps) {
  const baseId = useId()
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set())

  if (items.length === 0) return <>{empty ?? null}</>

  const toggle = (id: string) =>
    setOpenIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <ul className={`space-y-2 ${className}`} data-testid="mobile-card-list">
      {items.map((item) => {
        const body = (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-sm font-semibold break-words">
                {item.title}
              </div>
              {item.state && (
                <span className="shrink-0 text-xs font-semibold">
                  {item.state}
                </span>
              )}
            </div>
            {item.detail && (
              <div className="mt-1 text-sm break-words">{item.detail}</div>
            )}
            {item.meta && item.meta.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                {item.meta.map((entry, index) => (
                  <span key={index}>{entry}</span>
                ))}
              </div>
            )}
          </>
        )

        if (item.expand !== undefined && !item.href) {
          const open = openIds.has(item.id)
          const panelId = `${baseId}-${item.id.replace(/[^A-Za-z0-9_-]/g, '_')}`
          return (
            <li
              key={item.id}
              className="min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg)"
              data-expanded={open}
            >
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-(--kit-pad) py-(--kit-row-y) text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent)"
              >
                <span className="block min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words text-sm font-semibold">
                      {item.title}
                    </span>
                    {item.state && (
                      <span className="shrink-0 text-xs font-semibold">
                        {item.state}
                      </span>
                    )}
                  </span>
                  {item.detail && (
                    <span className="mt-0.5 block break-words text-xs">
                      {item.detail}
                    </span>
                  )}
                  {item.meta && item.meta.length > 0 && (
                    <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                      {item.meta.map((entry, index) => (
                        <span key={index}>{entry}</span>
                      ))}
                    </span>
                  )}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
                />
              </button>
              {open && (
                <div
                  id={panelId}
                  className="space-y-3 border-t border-(--card-border) p-(--kit-pad) [&_button]:min-h-11 [&_button]:min-w-11"
                >
                  {item.expand}
                  {item.action && <div>{item.action}</div>}
                </div>
              )}
            </li>
          )
        }

        return (
          <li key={item.id} className="min-w-0">
            {item.href ? (
              <>
                <Link
                  href={item.href}
                  className="block min-h-[44px] rounded-lg border border-(--card-border) bg-(--card-bg) p-3"
                >
                  {body}
                </Link>
                {item.action && (
                  <div className="mt-2 [&_button]:min-h-11 [&_button]:min-w-11">
                    {item.action}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-lg border border-(--card-border) bg-(--card-bg) p-3">
                {body}
                {item.action && (
                  <div className="mt-2 [&_button]:min-h-11 [&_button]:min-w-11">
                    {item.action}
                  </div>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
