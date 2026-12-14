'use client'
import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { assignmentFailure } from '@/app/components/error/recovery'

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

const logger = createComponentLogger('boss-assignments.error')

interface ErrorProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function BossAssignmentsError({ error, reset }: ErrorProps) {
  const [outcome, setOutcome] = useState<ChunkReloadOutcome | 'pending'>(() =>
    isChunkLoadError(error) ? 'pending' : 'ignored'
  )

  useEffect(() => {
    logger.error({ err: error }, 'Boss assignments error:')
    const result = handleChunkLoadError(error)
    setOutcome(result)
    if (result !== 'ignored' || isTransientBrowserBoundaryError(error)) {
      return
    }
    // Route-segment boundaries bypass global-error, so report to Sentry here.
    captureSentryException(error, {
      tags: {
        component: 'boss-assignments-error',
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
    <RecoveryPanel
      notice={assignmentFailure}
      retry={reset}
      reference={error.digest}
      embedded
    />
  )
}
