'use client'

// Tier-3 page tab rail below the desktop sidebar and top strip. Controlled; a tab
// with `href` renders as a Link and does not fire `onValueChange`.

import { ChromeLink as Link } from './ChromeLink'
import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '@/app/lib/utils/cn'

export interface PageTab {
  value: string
  label: string
  /** Compact alternative when several sections share a phone-width rail. */
  shortLabel?: string
  icon?: ReactNode
  badge?: ReactNode
  /** Optional paired ids for same-page tab panels. */
  id?: string
  controls?: string
  /** Renders as `next/link` instead of firing `onValueChange`; active state follows `value`. */
  href?: string
  disabled?: boolean
}

export interface PageTabsSubnavProps {
  tabs: PageTab[]
  value: string
  onValueChange?: (value: string) => void
  className?: string
  /** Default 'Page tabs'; override when several rails are mounted. */
  ariaLabel?: string
}

export function PageTabsSubnav({
  tabs,
  value,
  onValueChange,
  className,
  ariaLabel = 'Page tabs'
}: PageTabsSubnavProps) {
  if (tabs.length === 0) return null

  const enabled = tabs.filter((tab) => !tab.disabled)
  const focusValue =
    enabled.find((tab) => tab.value === value)?.value ?? enabled[0]?.value

  // Manual activation keeps arrowing across remote reports cheap. Browser
  // activation still owns buttons and links, including opening a new tab.
  function moveFocus(event: KeyboardEvent<HTMLElement>) {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return
    const { key } = event
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', ' '].includes(key)) return
    const nodes = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        '[role="tab"]:not(:disabled)'
      )
    )
    const index = nodes.indexOf(event.target as HTMLElement)
    const current = nodes[index]
    if (!current) return
    if (key === ' ') {
      if (current.tagName === 'A') {
        event.preventDefault()
        current.click()
      }
      return
    }
    event.preventDefault()
    const forward =
      getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1
    const next =
      key === 'Home'
        ? 0
        : key === 'End'
          ? nodes.length - 1
          : (index +
              nodes.length +
              (key === 'ArrowRight' ? forward : -forward)) %
            nodes.length
    const target = nodes[next]
    if (!target) return
    target.focus({ preventScroll: true })
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }
  return (
    <div
      className={cn(
        'border-b border-(--card-border) overflow-x-auto scrollbar-hide',
        'min-w-0 max-w-full',
        className
      )}
    >
      <nav
        aria-label={ariaLabel}
        onKeyDown={moveFocus}
        className="-mb-px flex space-x-1 min-w-max"
        role="tablist"
      >
        {tabs.map((tab) => {
          const active = tab.value === value
          const baseCls = cn(
            'min-h-[44px] px-2.5 md:px-4 py-2 text-xs md:text-sm font-medium transition-colors duration-200',
            'border-b-2 focus-visible:outline-offset-[-3px] whitespace-nowrap shrink-0 inline-flex items-center gap-2',
            tab.shortLabel &&
              'max-sm:flex-1 max-sm:justify-center max-sm:px-1.5',
            active
              ? 'border-accent-wh40k text-primary-wh40k font-semibold bg-(--hover-bg) rounded-t-lg'
              : 'border-transparent text-secondary-wh40k hover:text-primary-wh40k hover:border-(--text-secondary)',
            tab.disabled && 'opacity-40 pointer-events-none'
          )

          const inner = (
            <>
              {tab.icon && (
                <span className="inline-flex items-center" aria-hidden>
                  {tab.icon}
                </span>
              )}
              {tab.shortLabel && (
                <span className="sm:hidden">{tab.shortLabel}</span>
              )}
              <span className={tab.shortLabel ? 'hidden sm:inline' : undefined}>
                {tab.label}
              </span>
              {tab.badge && (
                <span
                  className={cn(
                    'ml-1 inline-flex items-center rounded-sm px-1.5 py-0.5 text-[11px] font-bold leading-none uppercase tracking-wider',
                    active
                      ? 'bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-(--accent)'
                      : 'bg-(--card-bg) text-secondary-wh40k'
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </>
          )

          if (tab.href && !tab.disabled) {
            return (
              <Link
                key={tab.value}
                href={tab.href}
                className={baseCls}
                id={tab.id}
                aria-label={
                  tab.shortLabel && tab.shortLabel !== tab.label
                    ? tab.shortLabel + ' · ' + tab.label
                    : undefined
                }
                aria-controls={tab.controls}
                role="tab"
                aria-selected={active}
                aria-current={active ? 'page' : undefined}
                tabIndex={tab.value === focusValue ? 0 : -1}
                data-testid={`page-tab-${tab.value}`}
              >
                {inner}
              </Link>
            )
          }

          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => !tab.disabled && onValueChange?.(tab.value)}
              className={baseCls}
              id={tab.id}
              aria-label={
                tab.shortLabel && tab.shortLabel !== tab.label
                  ? tab.shortLabel + ' · ' + tab.label
                  : undefined
              }
              aria-controls={tab.controls}
              role="tab"
              aria-selected={active}
              aria-current={active ? 'page' : undefined}
              tabIndex={tab.value === focusValue ? 0 : -1}
              disabled={tab.disabled}
              data-testid={`page-tab-${tab.value}`}
            >
              {inner}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
