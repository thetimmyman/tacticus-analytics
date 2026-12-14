import type { ComponentType } from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ChartErrorBoundary } from '@/app/components/error/ChartErrorBoundary'

const { loggerErrorMock, reset } = vi.hoisted(() => ({
  loggerErrorMock: vi.fn(),
  reset: vi.fn()
}))

vi.mock('@/app/components/error/ErrorBoundary', () => ({
  ErrorBoundary: ({
    fallbackRender: Fallback,
    section,
    onRetry,
    onError
  }: {
    section?: string
    onRetry?: () => void
    fallbackRender: ComponentType<{
      resetErrorBoundary: () => void
      section?: string
    }>
    onError?: (error: Error, errorInfo: { componentStack?: string }) => void
  }) => {
    onError?.(new Error('Boom'), { componentStack: 'stack' })
    return (
      <Fallback
        section={section}
        resetErrorBoundary={() => {
          onRetry?.()
          reset()
        }}
      />
    )
  }
}))

vi.mock('@/app/lib/logging/client', () => ({
  createComponentLogger: () => ({ error: loggerErrorMock })
}))

describe('ChartErrorBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders chart-specific fallback content', () => {
    render(
      <ChartErrorBoundary chartName="Damage Chart">
        <div>Child</div>
      </ChartErrorBoundary>
    )

    expect(screen.getByText('Damage Chart unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(reset).toHaveBeenCalledTimes(1)
    expect(loggerErrorMock).toHaveBeenCalledWith(
      expect.objectContaining({ chartName: 'Damage Chart' }),
      'Chart rendering error:'
    )
  })
})
