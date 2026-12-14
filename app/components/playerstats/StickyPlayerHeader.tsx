'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@tacticus/ui-kit'
import { ArrowLeft, UserRound } from 'lucide-react'
import { MemberName } from '@/app/components/ui/MemberName'
import { cn } from '@/app/lib/utils/cn'

interface StickyPlayerHeaderProps {
  playerName: string
  guildName: string
  season: string
  showBackButton: boolean
  clusterCode?: string
  title?: string
  onBackClick: () => void
}

// Observer fallback only: CSS supplies first-paint offsets; the inline offset
// applies once [data-app-chrome] is measured.
const FALLBACK_CHROME_OFFSET_PX = 48

const measureChromeOffset = (): number | null => {
  const chromes = document.querySelectorAll<HTMLElement>('[data-app-chrome]')
  for (const chrome of chromes) {
    if (chrome.offsetHeight > 0) return chrome.offsetHeight
  }
  return null
}

export function StickyPlayerHeader({
  playerName,
  guildName,
  season,
  showBackButton,
  clusterCode,
  title,
  onBackClick
}: StickyPlayerHeaderProps) {
  // The panel sits in flow and condenses once under the chrome, never covering stats.
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const [condensed, setCondensed] = useState(false)
  const [chromeOffset, setChromeOffset] = useState<number | null>(null)

  useEffect(() => {
    const remeasure = () => setChromeOffset(measureChromeOffset())
    remeasure()
    window.addEventListener('resize', remeasure)
    return () => window.removeEventListener('resize', remeasure)
  }, [])

  const effectiveOffset = chromeOffset ?? FALLBACK_CHROME_OFFSET_PX

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || typeof IntersectionObserver === 'undefined') return
    let scrollFrame: number | null = null

    const updateFromGeometry = () => {
      scrollFrame = null
      setCondensed(sentinel.getBoundingClientRect().top <= effectiveOffset)
    }

    const handleScroll = () => {
      if (scrollFrame !== null) return
      scrollFrame = window.requestAnimationFrame(updateFromGeometry)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        // Batches arrive oldest-first; the last entry is current.
        const latest = entries[entries.length - 1]
        if (latest) setCondensed(!latest.isIntersecting)
      },
      { rootMargin: `-${effectiveOffset}px 0px 0px 0px`, threshold: 0 }
    )
    observer.observe(sentinel)
    // Mobile WebKit can defer IntersectionObserver after scripted scrolls; the geometry
    // fallback forces layout every frame, so it runs only on Safari-family WebKit.
    const isSafariWebKit =
      typeof navigator !== 'undefined' &&
      /AppleWebKit/i.test(navigator.userAgent) &&
      !/Chrome|Chromium|Edg\/|Android/i.test(navigator.userAgent)
    if (isSafariWebKit) {
      window.addEventListener('scroll', handleScroll, { passive: true })
    }
    return () => {
      observer.disconnect()
      if (isSafariWebKit) window.removeEventListener('scroll', handleScroll)
      if (scrollFrame !== null) window.cancelAnimationFrame(scrollFrame)
    }
  }, [effectiveOffset])

  return (
    <>
      {/* Sentinel: leaving the band below the chrome pins and condenses the header. */}
      <div ref={sentinelRef} aria-hidden="true" />
      <div
        data-testid="selected-player-header"
        data-player-identity={playerName}
        data-condensed={condensed || undefined}
        style={chromeOffset === null ? undefined : { top: chromeOffset }}
        className={cn(
          'sticky top-12 z-40 border-b border-(--card-border) bg-(--dropdown-bg-solid) transition-shadow motion-reduce:transition-none',
          condensed ? 'shadow-md' : 'rounded-t-xl border-x border-t'
        )}
      >
        <div
          className={cn(
            'flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-(--kit-pad)',
            condensed ? 'py-1' : 'py-2'
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {!condensed && (
              <span className="hidden size-11 shrink-0 items-center justify-center rounded-xl border border-(--card-border) bg-[color-mix(in_srgb,var(--accent)_9%,transparent)] text-primary-wh40k sm:inline-flex">
                <UserRound aria-hidden size={21} />
              </span>
            )}
            <div className="min-w-0">
              {!condensed && (
                <p className="text-xs font-medium text-secondary-wh40k">
                  {title ?? 'Selected Player'}
                </p>
              )}
              <h1
                className={cn(
                  'font-bold text-primary-wh40k',
                  condensed
                    ? 'text-sm'
                    : 'text-lg leading-tight wrap-anywhere sm:text-xl'
                )}
                title={playerName}
              >
                <span className={condensed ? 'block truncate' : undefined}>
                  <MemberName value={playerName} />
                </span>
              </h1>
              {!condensed && (
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 pt-1 text-xs text-secondary-wh40k">
                  <span className="wrap-anywhere">{guildName}</span>
                  <span className="font-semibold tabular-nums">
                    Season {season}
                  </span>
                  {clusterCode && (
                    <span className="wrap-anywhere">Cluster {clusterCode}</span>
                  )}
                </div>
              )}
            </div>
          </div>
          {showBackButton && (
            <Button
              type="button"
              className="min-h-11 shrink-0 gap-1 px-2 text-sm"
              variant="outline"
              size="sm"
              onClick={onBackClick}
              aria-label="Back to My Stats"
            >
              <ArrowLeft aria-hidden size={16} />
              <span className="hidden md:inline">Back to</span> My Stats
            </Button>
          )}
        </div>
      </div>
    </>
  )
}
