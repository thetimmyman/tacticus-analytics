import { Button, Panel } from '@tacticus/ui-kit'

interface Props {
  loaded: boolean
  pending: boolean
  failed: boolean
  refreshing?: boolean
  refresh: () => void
}

export function SnapshotStatus({
  loaded,
  pending,
  failed,
  refreshing,
  refresh
}: Props) {
  if (loaded && !failed) return null
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role={failed ? 'alert' : 'status'} className="text-sm">
          {pending
            ? 'Loading matchups…'
            : failed
              ? loaded
                ? 'Could not refresh matchups. Showing the previous report.'
                : 'Could not load matchups.'
              : 'No matchup data yet. The report updates hourly.'}
        </p>
        {failed && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 text-sm"
            loading={refreshing}
            loadingText="Retrying…"
            onClick={refresh}
          >
            Try again
          </Button>
        )}
      </div>
    </Panel>
  )
}
