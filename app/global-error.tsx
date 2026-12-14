'use client'
import { GlobalFallback } from '@/app/components/error/GlobalFallback'

import { useEffect, useState } from 'react'
import { captureSentryException } from '@/app/lib/monitoring/sentry'
import { browserRenderErrorTags } from '@/app/lib/monitoring/browser-render-error'
import { isTransientBrowserBoundaryError } from '@/app/lib/monitoring/browser-boundary-filter'
import {
  handleChunkLoadError,
  isChunkLoadError,
  type ChunkReloadOutcome
} from '@/app/lib/client/chunk-reload'

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  // A stale chunk can throw at render: use the same once-per-build reload guard
  // as the window listeners, seeded from isChunkLoadError() so nothing flashes.
  const [outcome, setOutcome] = useState<ChunkReloadOutcome | 'pending'>(() =>
    isChunkLoadError(error) ? 'pending' : 'ignored'
  )

  useEffect(() => {
    const result = handleChunkLoadError(error)
    setOutcome(result)
    // Report only errors handleChunkLoadError did not already report.
    if (result === 'ignored' && !isTransientBrowserBoundaryError(error)) {
      captureSentryException(error, {
        tags: {
          component: 'app-global-error',
          ...browserRenderErrorTags(
            error,
            typeof window !== 'undefined' ? window.location.pathname : undefined
          )
        }
      })
    }
  }, [error])

  if (outcome === 'pending' || outcome === 'attempted') {
    return null
  }

  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <GlobalFallback retry={reset} reference={error.digest} />
      </body>
    </html>
  )
}
