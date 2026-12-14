'use client'

import React from 'react'
import { ErrorBoundary, type ErrorFallbackRenderProps } from './ErrorBoundary'
import { SectionFallback } from './SectionFallback'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('components.error.ChartErrorBoundary')

interface ChartErrorBoundaryProps {
  children: React.ReactNode
  chartName?: string
}

function ChartFallback({
  section,
  resetErrorBoundary
}: ErrorFallbackRenderProps) {
  return (
    <SectionFallback
      variant="chart"
      title={section}
      retry={resetErrorBoundary}
    />
  )
}

export function ChartErrorBoundary({
  children,
  chartName = 'Chart'
}: ChartErrorBoundaryProps) {
  return (
    <ErrorBoundary
      section={chartName + ' unavailable'}
      fallbackRender={ChartFallback}
      onError={(error, errorInfo) => {
        logger.error(
          {
            error,
            errorInfo,
            chartName,
            component: 'ChartErrorBoundary'
          },
          'Chart rendering error:'
        )
      }}
    >
      {children}
    </ErrorBoundary>
  )
}
