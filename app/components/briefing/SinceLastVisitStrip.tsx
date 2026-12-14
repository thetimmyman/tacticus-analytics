'use client'

/**
 * "Since your last visit" deltas. The cutoff advances only after hydration, so a
 * failed render or second tab never marks updates seen.
 */

import { useEffect, useRef, useState } from 'react'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { Sparkles, X } from 'lucide-react'
import type { BriefingDelta } from '@/app/lib/briefing/load-since-last-visit'

interface SinceLastVisitStripProps {
  deltas: BriefingDelta[]
  snapshotAtIso: string
}

export default function SinceLastVisitStrip({
  deltas,
  snapshotAtIso
}: SinceLastVisitStripProps) {
  const [dismissed, setDismissed] = useState(false)
  const advanced = useRef(false)

  useEffect(() => {
    if (advanced.current) return
    advanced.current = true
    void fetch('/api/briefing/seen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotAt: snapshotAtIso })
    }).catch(() => {
      /* best-effort; a missed advance just re-shows the same deltas next visit */
    })
  }, [snapshotAtIso])

  if (dismissed || deltas.length === 0) return null

  return (
    <div
      className="relative flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-(--card-border) border-l-2 border-l-(--accent) bg-(--surface-well) py-1 pl-3 pr-14"
      aria-label="Since your last visit"
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-(--accent)" aria-hidden />
      <span className="shrink-0 whitespace-nowrap font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
        Since your last visit
      </span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary-wh40k">
        {deltas.map((d) =>
          d.href ? (
            <Link
              key={d.kind}
              href={d.href}
              className="inline-flex min-h-11 items-center font-semibold text-primary-wh40k underline underline-offset-4"
            >
              {d.label}
            </Link>
          ) : (
            <span key={d.kind}>{d.label}</span>
          )
        )}
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="absolute right-1 top-1/2 -translate-y-1/2 grid size-11 place-items-center rounded-lg text-secondary-wh40k transition-colors hover:bg-(--hover-bg) hover:text-primary-wh40k"
        aria-label="Dismiss"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  )
}
