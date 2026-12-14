'use client'
import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { pageFailure } from '@/app/components/error/recovery'

import { useEffect, useState } from 'react'
import { createComponentLogger } from '@/app/lib/logging/client'
import { captureSentryException } from '@/app/lib/monitoring/sentry'
import { browserRenderErrorTags } from '@/app/lib/monitoring/browser-render-error'
import { isTransientBrowserBoundaryError } from '@/app/lib/monitoring/browser-boundary-filter'
import {
  handleChunkLoadError,
  isChunkLoadError,
  type ChunkReloadOutcome
} from '@/app/lib/client/chunk-reload'

const logger = createComponentLogger('app.error')

export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const [outcome, setOutcome] = useState<ChunkReloadOutcome | 'pending'>(() =>
    isChunkLoadError(error) ? 'pending' : 'ignored'
  )

  useEffect(() => {
    logger.error({ err: error }, 'Route error boundary caught an error')
    // Stale/corrupted chunks get the guarded once-per-build reload; only
    // errors the guard did not already report (or suppress) are captured here.
    const result = handleChunkLoadError(error)
    setOutcome(result)
    if (result !== 'ignored' || isTransientBrowserBoundaryError(error)) {
      return
    }
    // This boundary catches far more than global-error; report so nothing is lost.
    captureSentryException(error, {
      tags: {
        component: 'app-error',
        ...browserRenderErrorTags(
          error,
          typeof window !== 'undefined' ? window.location.pathname : undefined
        )
      }
    })
  }, [error])

  if (outcome === 'pending' || outcome === 'attempted') {
    return null
  }

  return (
    <main id="main-content">
      <RecoveryPanel
        notice={pageFailure}
        retry={reset}
        reference={error.digest}
      />
    </main>
  )
}
