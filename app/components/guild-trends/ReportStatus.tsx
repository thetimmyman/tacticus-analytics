import type { UseQueryResult } from '@tanstack/react-query'

type Status = Pick<
  UseQueryResult,
  'isLoading' | 'isError' | 'isFetching' | 'isRefetchError' | 'refetch'
>

export function ReportStatus({ query, name }: { query: Status; name: string }) {
  if (query.isLoading)
    return (
      <p
        role="status"
        className="rounded-lg border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm"
      >
        Loading {name.toLowerCase()}…
      </p>
    )
  if (!query.isError) return null
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-1 text-sm">
      <p role="alert" className="flex-1 basis-40">
        {name}{' '}
        {query.isRefetchError
          ? 'could not be refreshed. Showing the last results.'
          : 'unavailable.'}
      </p>
      <button
        type="button"
        className="min-h-11 rounded-lg px-3 font-semibold underline hover:bg-(--hover-bg)"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {query.isFetching ? 'Retrying…' : 'Retry'}
      </button>
    </div>
  )
}
