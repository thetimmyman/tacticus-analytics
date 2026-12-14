'use client'

import { useEffect, useRef } from 'react'
import { CircleCheck, TriangleAlert, X } from 'lucide-react'
import { Button, Panel } from '@tacticus/ui-kit'
import { CarouselEditor } from './CarouselEditor'
import { CarouselItemList, useHomepageFilters } from './CarouselItemList'
import { HomepageReview } from './HomepageReview'
import { useCarouselManager } from './useCarouselManager'

export function CarouselManager() {
  const state = useCarouselManager()
  const filters = useHomepageFilters()
  const status = useRef<HTMLDivElement>(null)
  const { notice, editing } = state
  useEffect(() => {
    if (!notice || notice.field) return
    status.current?.focus()
    status.current?.scrollIntoView?.({ block: 'center' })
  }, [notice])
  return (
    <div className="space-y-(--kit-gap) text-primary-wh40k">
      {notice && !notice.field && (
        <div
          ref={status}
          tabIndex={-1}
          className="flex items-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm"
        >
          {notice.warning ? (
            <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
          ) : (
            <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
          )}
          <p
            role={notice.warning ? 'alert' : 'status'}
            className="flex-1 wrap-anywhere"
          >
            {notice.message}
          </p>
          <button
            type="button"
            aria-label="Dismiss message"
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg)"
            onClick={state.clear}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {!state.ready && (
        <Panel>
          {state.failed ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p role="alert">Could not load homepage updates.</p>
              <Button
                className="min-h-11 text-sm"
                onClick={state.refresh}
                variant="outline"
              >
                Retry
              </Button>
            </div>
          ) : (
            <p role="status" className="text-sm">
              Loading homepage updates…
            </p>
          )}
        </Panel>
      )}
      {editing ? (
        <CarouselEditor state={state} />
      ) : (
        state.ready && <CarouselItemList state={state} filters={filters} />
      )}
      <HomepageReview state={state} />
    </div>
  )
}
