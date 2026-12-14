'use client'

import React from 'react'
import { ErrorBoundary, type ErrorFallbackRenderProps } from './ErrorBoundary'
import { SectionFallback } from './SectionFallback'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('components.error.DataErrorBoundary')

interface DataErrorBoundaryProps {
  children: React.ReactNode
  onRetry?: () => void
  fallbackMessage?: string
}

function DataFallback({
  section,
  resetErrorBoundary
}: ErrorFallbackRenderProps) {
  return (
    <SectionFallback
      variant="data"
      title={section}
      retry={resetErrorBoundary}
    />
  )
}

export function DataErrorBoundary({
  children,
  onRetry,
  fallbackMessage = 'Failed to load data'
}: DataErrorBoundaryProps) {
  return (
    <ErrorBoundary
      section={fallbackMessage}
      onRetry={onRetry}
      fallbackRender={DataFallback}
      onError={(error, errorInfo) => {
        logger.error(
          {
            error,
            errorInfo,
            component: 'DataErrorBoundary'
          },
          'Data fetch error:'
        )
      }}
    >
      {children}
    </ErrorBoundary>
  )
}
