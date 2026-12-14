'use client'
import { ErrorBoundary } from '@/app/components/error/ErrorBoundary'
import TokenAvailability from '@/app/components/TokenAvailability'
import { AlertCircle } from 'lucide-react'
import { Button, Panel } from '@tacticus/ui-kit'
import { useRouter } from 'next/navigation'

interface TokenAvailabilityErrorFallbackProps {
  resetErrorBoundary: () => void
}

function TokenAvailabilityErrorFallback({
  resetErrorBoundary
}: TokenAvailabilityErrorFallbackProps) {
  const router = useRouter()
  return (
    <Panel title="Token Availability" headingLevel={2}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="alert" className="flex gap-2">
          <AlertCircle
            className="size-5 shrink-0 text-(--danger)"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-primary-wh40k">
              Token Data Unavailable
            </p>
            <p className="text-sm text-secondary-wh40k">
              Try again or check your Player API key.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" onClick={resetErrorBoundary}>
            Retry
          </Button>
          <Button
            className="min-h-11"
            variant="outline"
            onClick={() => router.push('/api-keys')}
          >
            Check API Key
          </Button>
        </div>
      </div>
    </Panel>
  )
}

interface TokenAvailabilityProps {
  guildRaidTokens?: {
    current: number
    max: number
    nextInSeconds: number | null
  }
  bombTokens?: {
    current: number
    max: number
    nextInSeconds: number | null
  }
  hasPlayerApiKey?: boolean
  onLiveTokens?: (
    guildRaid: {
      current: number
      max: number
      nextInSeconds: number | null
    },
    bomb?: {
      current: number
      max: number
      nextInSeconds: number | null
    } | null
  ) => void
}

export default function TokenAvailabilityWithBoundary(
  props: TokenAvailabilityProps
) {
  return (
    <ErrorBoundary
      section="Token Availability"
      fallbackRender={TokenAvailabilityErrorFallback}
      // Stable fallback with manual Retry: auto-reset would loop a failing panel every 30s.
      autoReset={false}
    >
      <TokenAvailability {...props} />
    </ErrorBoundary>
  )
}
