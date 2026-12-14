import { AlertCircle, BarChart3, Bug, Home, RefreshCcw } from 'lucide-react'
import type { ParsedError } from '@tacticus/app-core/errors'

const action =
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

function explanation(kind: 'chart' | 'data' | 'section', code?: string) {
  if (code === 'SESSION_EXPIRED')
    return 'Your session expired. Go home to sign in again.'
  if (code === 'UNAUTHORIZED' || code === 'FORBIDDEN')
    return 'Your account does not have access to this section. Check your guild and role.'
  if (kind === 'chart')
    return 'You can retry this chart without leaving the report.'
  if (kind === 'data')
    return 'Try loading this section again. The rest of the page will stay open.'
  return 'Try again here first. Reloading the page can discard unsaved changes.'
}

export function SectionFallback({
  variant = 'section',
  title = 'This section could not load',
  retry,
  home,
  reload,
  error,
  reference,
  showDetails = false
}: {
  variant?: 'section' | 'chart' | 'data'
  title?: string
  retry: () => void
  home?: () => void
  reload?: () => void
  error?: ParsedError | null
  reference?: string | null
  showDetails?: boolean
}) {
  const Icon = variant === 'chart' ? BarChart3 : AlertCircle
  const Heading = variant === 'section' ? 'h2' : 'h3'
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-(--kit-gap) rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-primary-wh40k">
      <div
        role="alert"
        className="flex min-w-0 flex-[1_1_16rem] items-start gap-2.5"
      >
        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-(--hover-bg) text-(--accent)">
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1 wrap-anywhere">
          <Heading className="text-base font-bold leading-tight tracking-tight">
            {title}
          </Heading>
          <p className="text-sm leading-snug text-secondary-wh40k">
            {explanation(variant, error?.code)}
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={retry}
          className="inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg bg-accent-wh40k px-3 text-sm font-semibold text-on-accent-wh40k hover:filter-none"
        >
          <RefreshCcw className="size-4" aria-hidden="true" />
          {variant === 'section' ? 'Try again' : 'Retry'}
        </button>
        {home && (
          <button type="button" onClick={home} className={action}>
            <Home className="size-4" aria-hidden="true" />
            Go home
          </button>
        )}
        {reload && (
          <button type="button" onClick={reload} className={action}>
            Reload page
          </button>
        )}
      </div>
      {reference && (
        <p className="min-w-0 basis-full border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k wrap-anywhere">
          Error ID for support{' '}
          <code className="font-semibold">{reference}</code>
        </p>
      )}
      {showDetails && error && (
        <details className="min-w-0 basis-full">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-semibold text-(--accent) hover:underline">
            <Bug aria-hidden="true" className="size-4" />
            Technical details
          </summary>
          <div className="space-y-2 rounded-lg bg-(--hover-bg) p-2 text-xs text-secondary-wh40k">
            <pre className="whitespace-pre-wrap wrap-anywhere">
              {error.message}
            </pre>
            {error.stack && (
              <pre className="whitespace-pre-wrap wrap-anywhere">
                {error.stack}
              </pre>
            )}
          </div>
        </details>
      )}
    </div>
  )
}
