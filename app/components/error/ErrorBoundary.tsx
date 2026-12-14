'use client'

import { Component, ErrorInfo, ReactNode, type ComponentType } from 'react'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('components.error.ErrorBoundary')
import { parseError, type ParsedError } from '@tacticus/app-core/errors'
import { getVersionInfo } from '@tacticus/app-core/error-handler'
import { SectionFallback } from './SectionFallback'
import { authConfig } from '@/app/lib/auth/config'
import { captureSentryException } from '@/app/lib/monitoring/sentry'
import { browserRenderErrorTags } from '@/app/lib/monitoring/browser-render-error'
import { isTransientBrowserBoundaryError } from '@/app/lib/monitoring/browser-boundary-filter'
import { generateId } from '@/app/lib/utils/id-generation'
import {
  isChunkLoadError,
  resolveChunkReloadOutcome,
  type ChunkReloadOutcome
} from '@/app/lib/client/chunk-reload'

export interface ErrorFallbackRenderProps {
  error: ParsedError | null
  resetErrorBoundary: () => void
  section?: string
}

interface Props {
  children: ReactNode
  fallback?: ReactNode
  fallbackRender?: ComponentType<ErrorFallbackRenderProps>
  section?: string
  onRetry?: () => void
  onError?: (error: ParsedError, errorInfo: ErrorInfo) => void
  showDetails?: boolean
  resetKeys?: Array<string | number>
  resetOnPropsChange?: boolean
  /**
   * When false, the fallback stays until an explicit reset instead of retrying every
   * 30s; auto-reset turns a persistent throw into a remount loop that spams Sentry.
   */
  autoReset?: boolean
}

interface State {
  hasError: boolean
  error: ParsedError | null
  errorInfo: ErrorInfo | null
  errorId: string | null
  chunkReloadOutcome: ChunkReloadOutcome | 'pending'
}

export class ErrorBoundary extends Component<Props, State> {
  private resetTimeoutId: number | null = null

  constructor(props: Props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: null,
      chunkReloadOutcome: 'ignored'
    }
  }

  static getDerivedStateFromError(error: Error): State {
    const parsedError = parseError(error)
    const errorId = generateId('error', 9)

    return {
      hasError: true,
      error: parsedError,
      errorInfo: null,
      errorId,
      chunkReloadOutcome: isChunkLoadError(error) ? 'pending' : 'ignored'
    }
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // ChunkLoadError = stale chunk after a deploy. This boundary captures to Sentry itself,
    // so it uses resolveChunkReloadOutcome() rather than the chunk-reload guard.
    const chunkReloadOutcome = resolveChunkReloadOutcome(error)

    if (chunkReloadOutcome === 'attempted') {
      // Reload triggered; auto-recovered chunk errors are not reported.
      this.setState({ chunkReloadOutcome: 'attempted' })
      return
    }

    const parsedError = parseError(error)
    const versionInfo = getVersionInfo()

    logger.error(
      {
        error: parsedError,
        errorInfo,
        errorId: this.state.errorId,
        componentStack: errorInfo.componentStack,
        errorBoundary: this.constructor.name,
        version: versionInfo
      },
      'ErrorBoundary caught an error:'
    )

    if (!isTransientBrowserBoundaryError(error)) {
      // One Sentry capture of the original Error; parseError()'s plain object mis-groups.
      captureSentryException(error, {
        tags: {
          component: 'ErrorBoundary',
          boundary: this.constructor.name,
          // App-wide tag so deploy churn groups consistently.
          ...(chunkReloadOutcome === 'suppressed'
            ? { chunk_reload: 'suppressed' }
            : {}),
          ...browserRenderErrorTags(
            error,
            typeof window !== 'undefined' ? window.location.pathname : undefined
          )
        },
        extra: {
          errorId: this.state.errorId,
          componentStack: errorInfo.componentStack,
          version: versionInfo,
          message: error.message,
          url: typeof window !== 'undefined' ? window.location.href : undefined,
          userAgent:
            typeof navigator !== 'undefined' ? navigator.userAgent : undefined
        }
      })
    }

    this.setState({ errorInfo, chunkReloadOutcome })
    this.scheduleReset()

    if (this.props.onError) {
      this.props.onError(parsedError, errorInfo)
    }
  }

  override componentDidUpdate(prevProps: Props) {
    const { resetKeys, resetOnPropsChange } = this.props
    const { hasError } = this.state

    if (resetOnPropsChange && hasError) {
      if (prevProps.children !== this.props.children) {
        this.resetError()
      }
    }

    if (resetKeys && hasError) {
      const prevResetKeys = prevProps.resetKeys || []
      if (resetKeys.some((key, index) => key !== prevResetKeys[index])) {
        this.resetError()
      }
    }
  }

  override componentWillUnmount() {
    if (this.resetTimeoutId) {
      window.clearTimeout(this.resetTimeoutId)
    }
  }

  private scheduleReset = () => {
    if (this.props.autoReset === false) return
    this.resetTimeoutId = window.setTimeout(() => {
      this.resetError()
    }, 30000)
  }

  private resetError = () => {
    if (this.resetTimeoutId) {
      window.clearTimeout(this.resetTimeoutId)
      this.resetTimeoutId = null
    }

    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: null,
      chunkReloadOutcome: 'ignored'
    })
  }

  private retry = () => {
    this.props.onRetry?.()
    this.resetError()
  }

  private reload = () => {
    window.location.reload()
  }

  private goHome = () => {
    window.location.href = authConfig.redirects.afterLogin || '/'
  }

  override render() {
    if (this.state.hasError) {
      if (
        this.state.chunkReloadOutcome === 'pending' ||
        this.state.chunkReloadOutcome === 'attempted'
      ) {
        return null
      }

      if (this.props.fallbackRender) {
        const Fallback = this.props.fallbackRender
        return (
          <Fallback
            error={this.state.error}
            resetErrorBoundary={this.retry}
            section={this.props.section}
          />
        )
      }

      if (this.props.fallback) {
        return this.props.fallback
      }

      const { error, errorId } = this.state
      const isDev = process.env.NODE_ENV === 'development'
      const showDetails = this.props.showDetails ?? isDev

      return (
        <SectionFallback
          retry={this.retry}
          home={this.goHome}
          reload={this.reload}
          error={error}
          reference={errorId}
          showDetails={showDetails}
        />
      )
    }
    return this.props.children
  }
}
