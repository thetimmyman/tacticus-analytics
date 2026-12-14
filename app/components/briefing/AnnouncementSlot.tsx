'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import type { NewsItem } from '@/app/lib/briefing/announcement'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { AnnouncementSlide, noticeSurface } from './AnnouncementSlide'

interface AnnouncementSlotProps {
  items: NewsItem[]
  dismissibleIds?: readonly string[]
  onDismissItem?: (id: string) => void
}

const control =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-(--hover-bg)'
const ROTATE_MS = 8000

// Keep the server snapshot on hydration and retire time-limited codes
// even while the briefing stays open in a background tab.
function useCurrentAnnouncements(items: NewsItem[]) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const sync = () => setNow(Date.now())
    if (now === null) {
      sync()
      return
    }
    const deadlines = items.flatMap((item) =>
      item.expiresAt ? [item.expiresAt.getTime()] : []
    )
    if (!deadlines.length) return
    const next = Math.min(...deadlines.filter((time) => time > now))
    const timer = Number.isFinite(next)
      ? window.setTimeout(
          sync,
          Math.min(2147483647, Math.max(1, next - Date.now() + 1))
        )
      : undefined
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [items, now])
  return items.filter(
    (item) => !item.expiresAt || now === null || item.expiresAt.getTime() > now
  )
}

export default function AnnouncementSlot({
  items,
  dismissibleIds,
  onDismissItem
}: AnnouncementSlotProps) {
  const current = useCurrentAnnouncements(items)
  const count = current.length
  const [selected, setSelected] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovering, setHovering] = useState(false)
  const rotation = useRef<HTMLButtonElement>(null)
  const section = useRef<HTMLElement>(null)
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [viewport, api] = useEmblaCarousel({
    loop: true,
    align: 'start',
    watchFocus: false,
    watchSlides: false
  })
  const active = Math.min(selected, Math.max(count - 1, 0))
  // Embla's loop wraps a missing final slide to zero. Choose the same
  // announcement by ID where possible, otherwise the nearest survivor.
  const slideIds = useRef<string[]>([])
  useLayoutEffect(() => {
    const previous = slideIds.current
    const next = current.map((item) => item.id)
    slideIds.current = next
    if (
      !api ||
      !previous.length ||
      !next.length ||
      (previous.length === next.length &&
        next.every((id, i) => id === previous[i]))
    )
      return
    const index = api.selectedScrollSnap()
    const preserved = next.findIndex((id) => id === previous[index])
    api.reInit({
      startIndex: preserved >= 0 ? preserved : Math.min(index, next.length - 1)
    })
  })
  const pause = useCallback(() => setPaused(true), [])
  useEffect(() => {
    if (!api) return
    const sync = () => setSelected(api.selectedScrollSnap())
    sync()
    api.on('select', sync)
    api.on('reInit', sync)
    api.on('pointerDown', pause)
    document.addEventListener('visibilitychange', pause)
    return () => {
      api.off('select', sync)
      api.off('reInit', sync)
      api.off('pointerDown', pause)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [api, pause])
  const playing = count > 1 && !reduced && !paused
  useEffect(() => {
    if (!api || !playing || hovering) return
    const timer = window.setInterval(() => api.scrollNext(), ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [api, playing, hovering])

  if (!count) return null
  function dismiss(id: string) {
    pause()
    onDismissItem?.(id)
    requestAnimationFrame(() => section.current?.focus({ preventScroll: true }))
  }

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-roledescription="carousel"
      aria-label="Announcements"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocusCapture={(event) => {
        if (event.target !== rotation.current) pause()
      }}
      className={noticeSurface + ' md:flex md:items-stretch'}
    >
      <div
        className="min-w-0 flex-1 overflow-hidden"
        ref={viewport}
        aria-live={playing ? 'off' : 'polite'}
      >
        <div className="flex touch-pan-y items-start">
          {current.map((item, i) => {
            const shown = active === i
            const canDismiss =
              !!onDismissItem && dismissibleIds?.includes(item.id)
            return (
              <div
                key={item.id}
                role="group"
                aria-roledescription="slide"
                aria-label={i + 1 + ' of ' + count}
                aria-hidden={!shown}
                inert={!shown}
                className={
                  '@container/bulletin min-w-0 flex-[0_0_100%] ' +
                  (shown ? '' : 'h-0')
                }
              >
                <AnnouncementSlide
                  item={item}
                  active={shown}
                  onDismiss={canDismiss ? () => dismiss(item.id) : undefined}
                />
              </div>
            )
          })}
        </div>
      </div>
      {count > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1 border-t border-(--card-border) px-1 py-0.5 md:shrink-0 md:border-t-0 md:border-l md:px-2">
          {!reduced && (
            <button
              ref={rotation}
              type="button"
              className={control}
              aria-label={paused ? 'Play announcements' : 'Pause announcements'}
              onClick={() => setPaused(!paused)}
            >
              {paused ? (
                <Play aria-hidden="true" className="size-4" />
              ) : (
                <Pause aria-hidden="true" className="size-4" />
              )}
            </button>
          )}
          <button
            type="button"
            className={control}
            aria-label="Previous announcement"
            onClick={() => {
              pause()
              api?.scrollPrev(reduced)
            }}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <select
            className="min-h-11 min-w-24 rounded-lg border border-(--card-border) bg-(--input-bg) pl-3 text-base font-semibold text-primary-wh40k tabular-nums sm:text-sm"
            aria-label="Choose announcement"
            value={active}
            onChange={(event) => {
              pause()
              api?.scrollTo(Number(event.target.value), reduced)
            }}
          >
            {current.map((item, i) => (
              <option value={i} key={item.id}>
                {i + 1} / {count}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={control}
            aria-label="Next announcement"
            onClick={() => {
              pause()
              api?.scrollNext(reduced)
            }}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
    </section>
  )
}
