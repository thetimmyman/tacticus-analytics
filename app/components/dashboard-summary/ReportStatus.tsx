import { EmptyState } from '@tacticus/ui-kit'
import { RefreshCw } from 'lucide-react'

export type ReportState = 'pending' | 'failed' | 'ready'

export function reportState(query: {
  isError: boolean
  isPending: boolean
}): ReportState {
  return query.isError ? 'failed' : query.isPending ? 'pending' : 'ready'
}

export function ReportStatus({
  state,
  name,
  retry,
  empty
}: {
  state: ReportState
  name: string
  retry?: () => void
  empty?: string
}) {
  if (state === 'pending')
    return (
      <div
        className="flex min-h-28 items-center justify-center gap-2 text-sm text-secondary-wh40k"
        role="status"
      >
        <RefreshCw aria-hidden size={15} className="motion-safe:animate-spin" />
        Loading {name.toLowerCase()}…
      </div>
    )
  if (state === 'failed')
    return (
      <EmptyState
        size="sm"
        title={name + ' unavailable'}
        action={
          retry && (
            <button
              type="button"
              aria-label={'Retry ' + name.toLowerCase()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
              onClick={retry}
            >
              <RefreshCw aria-hidden size={15} />
              Retry
            </button>
          )
        }
      />
    )
  return (
    <EmptyState size="sm" title={empty ?? 'No results for these filters'} />
  )
}
