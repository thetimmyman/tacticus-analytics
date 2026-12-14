'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  Calendar,
  ChevronRight,
  ExternalLink,
  Gift,
  Megaphone,
  Newspaper,
  Snowflake,
  Sparkles,
  X
} from 'lucide-react'
import { CopyableId } from '@tacticus/ui-kit'
import type { NewsItem } from '@/app/lib/briefing/announcement'

export const announcementKinds = {
  news: { label: 'News', icon: Newspaper },
  feature: { label: 'New feature', icon: Sparkles },
  promo: { label: 'Promo code', icon: Gift },
  announcement: { label: 'Announcement', icon: Megaphone },
  event: { label: 'Event', icon: Calendar },
  seasonal: { label: 'Seasonal', icon: Snowflake }
}

export const noticeSurface =
  'min-w-0 overflow-hidden rounded-xl border border-[color-mix(in_srgb,var(--accent)_35%,var(--card-border))] bg-(--card-bg) bg-linear-to-r/srgb from-[color-mix(in_srgb,var(--accent)_7%,transparent)] to-transparent text-primary-wh40k'

function Destination({
  item,
  preview,
  children,
  active
}: {
  item: NewsItem
  preview: boolean
  children: ReactNode
  active: boolean
}) {
  const layout =
    'flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left'
  if (!item.href || preview) return <div className={layout}>{children}</div>
  return (
    <Link
      className={layout + ' hover:bg-(--hover-bg)'}
      href={item.href}
      tabIndex={active ? 0 : -1}
      target={item.external ? '_blank' : undefined}
      rel={item.external ? 'noopener noreferrer' : undefined}
    >
      {children}
      {item.external && <span className="sr-only">Opens in a new tab</span>}
    </Link>
  )
}

export function AnnouncementSlide({
  item,
  active = true,
  preview = false,
  onDismiss
}: {
  item: NewsItem
  active?: boolean
  preview?: boolean
  onDismiss?: () => void
}) {
  const { icon: Icon, label } = announcementKinds[item.type]
  const title = useRef<HTMLParagraphElement>(null)
  const description = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflow, setOverflow] = useState(false)
  useEffect(() => {
    if (!active) {
      setExpanded(false)
      return
    }
    if (expanded) return
    const measure = () =>
      setOverflow(
        [title.current, description.current].some(
          (node) => node && node.scrollHeight > node.clientHeight + 1
        )
      )
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    if (title.current) observer.observe(title.current)
    if (description.current) observer.observe(description.current)
    return () => observer.disconnect()
  }, [active, expanded, item.title, item.description])
  const Arrow = item.external ? ExternalLink : ChevronRight
  return (
    <div
      className={
        'space-y-1.5 p-(--kit-pad) ' +
        (item.promoCode
          ? '@min-[40rem]/bulletin:flex @min-[40rem]/bulletin:items-center @min-[40rem]/bulletin:gap-3 @min-[40rem]/bulletin:space-y-0'
          : '')
      }
    >
      <div className="flex min-w-0 flex-1 items-start gap-1">
        <Destination item={item} preview={preview} active={active}>
          <span
            aria-hidden="true"
            className="hidden size-10 shrink-0 place-items-center rounded-lg border border-(--card-border) bg-(--bg-secondary) text-(--accent) sm:grid"
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-secondary-wh40k uppercase">
              <Icon
                className="size-4 shrink-0 text-(--accent) sm:hidden"
                aria-hidden="true"
              />
              {label}
            </p>
            <p
              ref={title}
              className={
                'text-sm leading-snug font-bold wrap-anywhere text-primary-wh40k sm:text-base ' +
                (expanded ? '' : 'line-clamp-2')
              }
            >
              {item.title}
            </p>
            {item.description && (
              <p
                ref={description}
                className={
                  'text-sm leading-snug whitespace-pre-line wrap-anywhere text-secondary-wh40k ' +
                  (expanded ? '' : 'line-clamp-2')
                }
              >
                {item.description}
              </p>
            )}
          </div>
          {item.href && (
            <Arrow
              className="size-4 shrink-0 text-secondary-wh40k"
              aria-hidden="true"
            />
          )}
        </Destination>
        {onDismiss && (
          <button
            type="button"
            aria-label={'Dismiss: ' + item.title}
            tabIndex={active ? 0 : -1}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-secondary-wh40k hover:bg-(--hover-bg)"
            onClick={(e) => {
              e.preventDefault()
              onDismiss()
            }}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {(overflow || expanded || item.promoCode) && (
        <div
          className={
            'flex flex-wrap items-center gap-x-2 gap-y-1 sm:pl-12 ' +
            (item.promoCode
              ? '@min-[40rem]/bulletin:max-w-72 @min-[40rem]/bulletin:pl-0'
              : '')
          }
        >
          {(overflow || expanded) && (
            <button
              type="button"
              aria-expanded={expanded}
              className="min-h-11 rounded-lg px-2 text-sm font-semibold underline underline-offset-4 hover:bg-(--hover-bg)"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Show less' : 'Read more'}
            </button>
          )}
          {item.promoCode && (
            <CopyableId
              label="promo code"
              maxChars={item.promoCode.length}
              value={item.promoCode}
              className="max-w-full rounded-lg border border-dashed border-(--card-border) bg-(--bg-secondary) pl-3 [&_button]:min-h-11 [&_button]:min-w-11 [&_[role=status]:not(.sr-only)]:pb-1 [&_[role=status]:not(.sr-only)]:text-xs [&_code]:select-all [&_code]:text-sm [&_code]:font-semibold"
            />
          )}
        </div>
      )}
    </div>
  )
}
