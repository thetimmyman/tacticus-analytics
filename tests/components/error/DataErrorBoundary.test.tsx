import type { ComponentType } from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { DataErrorBoundary } from '@/app/components/error/DataErrorBoundary'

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

describe('DataErrorBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders fallback message and retry action', () => {
    const onRetry = vi.fn()

    render(
      <DataErrorBoundary onRetry={onRetry} fallbackMessage="Custom failure">
        <div>Child</div>
      </DataErrorBoundary>
    )

    expect(screen.getByText('Custom failure')).toBeInTheDocument()

    const retryButton = screen.getByRole('button', { name: 'Retry' })
    fireEvent.click(retryButton)

    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(reset).toHaveBeenCalledTimes(1)
    expect(loggerErrorMock).toHaveBeenCalledWith(
      expect.objectContaining({ component: 'DataErrorBoundary' }),
      'Data fetch error:'
    )
  })

  it('retries rendering without a separate data callback', () => {
    render(
      <DataErrorBoundary>
        <div>Child</div>
      </DataErrorBoundary>
    )

    expect(screen.getByText('Failed to load data')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(reset).toHaveBeenCalledTimes(1)
  })
})
