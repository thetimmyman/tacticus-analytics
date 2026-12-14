'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef
} from 'react'
import { ChevronDown, RefreshCw } from 'lucide-react'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('components.SeasonSelector')
import { useClusterContext } from '@/app/hooks/useClusterContext'

const seasonErrorCodes = new Set([
  'PGRST000',
  'PGRST001',
  'PGRST002',
  'PGRST003',
  'PGRST116',
  'PGRST202',
  'PGRST301',
  'PGRST302',
  'PGRST303',
  '42501',
  '22023',
  '57014',
  '42P01',
  '42883'
])

function seasonRequestDiagnostic(
  status: unknown,
  error: unknown,
  queryAborted: boolean,
  navigationAborted: boolean
) {
  const value =
    error && typeof error === 'object'
      ? (error as Record<string, unknown>)
      : null
  const code = typeof value?.code === 'string' ? value.code : null
  const bytes =
    code !== null && code.length <= 8192
      ? new TextEncoder().encode(code).byteLength
      : null
  const oversized = code !== null && (bytes === null || bytes > 8192)
  const statusCode =
    typeof status === 'number' &&
    Number.isInteger(status) &&
    status >= 0 &&
    status <= 599
      ? status
      : -1
  const message = typeof value?.message === 'string' ? value.message : ''
  // These are reported SDK categories, not independently observed network causes.
  return {
    operation: 'season_list',
    request_category:
      statusCode === 0
        ? 'transport-result-error'
        : statusCode >= 400
          ? 'http-result-error'
          : statusCode >= 200 && statusCode < 300
            ? 'success-result-error'
            : 'other-result-error',
    status_code: statusCode,
    reported_error_name:
      ['AbortError', 'TypeError', 'FetchError', 'Error'].find((name) =>
        message.startsWith(`${name}:`)
      ) ?? 'other',
    error_code:
      code === null || code === ''
        ? 'none'
        : seasonErrorCodes.has(code)
          ? code
          : 'other',
    error_code_bytes: oversized ? null : bytes,
    error_code_size:
      code === null ? 'absent' : oversized ? 'oversized' : 'within-bound',
    query_aborted: queryAborted,
    navigation_aborted: navigationAborted
  }
}

interface SeasonSelectorProps {
  currentSeason?: string
  selectedSeason?: number | null
  onSeasonChange?: (season: number | null) => void
  autoSelectLatest?: boolean
  compact?: boolean
}

export default function SeasonSelector({
  currentSeason,
  selectedSeason,
  onSeasonChange,
  autoSelectLatest = false,
  compact = false
}: SeasonSelectorProps) {
  const pickerId = useId()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const {
    guildCode,
    clusterCode,
    isLoading: isContextLoading
  } = useClusterContext()

  // Shared query (Navigation renders this twice). The RPC avoids lex-sorting TEXT "Season",
  // which let the row cap drop the newest seasons.
  const {
    data: seasons,
    isLoading,
    isFetching,
    isError,
    refetch
  } = useQuery({
    queryKey: ['seasonList', guildCode, clusterCode],
    enabled: !isContextLoading && !!guildCode,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    queryFn: async ({ signal }) => {
      // A hard reload aborts fetches before unmount; abort at navigation so teardown is
      // not reported as a fetch failure.
      const navigationController = new AbortController()
      const abortForNavigation = () => navigationController.abort()
      if (signal.aborted) abortForNavigation()
      else signal.addEventListener('abort', abortForNavigation, { once: true })
      window.addEventListener('beforeunload', abortForNavigation, {
        once: true
      })
      window.addEventListener('pagehide', abortForNavigation, { once: true })

      const { dbClient } = await import('@/app/lib/db/client')
      const supabase = dbClient()
      try {
        const { data, error, status } = await supabase
          .rpc('get_distinct_seasons_for_guild', {
            p_guild: guildCode ?? '',
            p_cluster_code: clusterCode ?? undefined
          })
          .abortSignal(navigationController.signal)
        if (navigationController.signal.aborted) return [] as string[]
        if (error) {
          logger.error(
            {
              err: error,
              ...seasonRequestDiagnostic(
                status,
                error,
                signal.aborted,
                navigationController.signal.aborted
              )
            },
            'Error fetching seasons:'
          )
          // A failed read must not look like a guild with no history.
          return null
        }
        return Array.isArray(data) ? data : []
      } finally {
        signal.removeEventListener('abort', abortForNavigation)
        window.removeEventListener('beforeunload', abortForNavigation)
        window.removeEventListener('pagehide', abortForNavigation)
      }
    }
  })

  const loading = isContextLoading || (!!guildCode && isLoading)
  const availableSeasons = useMemo(() => seasons ?? [], [seasons])

  useEffect(() => {
    if (!autoSelectLatest || !onSeasonChange || selectedSeason != null) {
      return
    }
    const latestSeason = availableSeasons[0]
    if (!latestSeason) {
      return
    }
    const parsedSeason = Number.parseInt(latestSeason, 10)
    if (!Number.isNaN(parsedSeason)) {
      onSeasonChange(parsedSeason)
    }
  }, [autoSelectLatest, availableSeasons, onSeasonChange, selectedSeason])

  const handleSeasonChange = useCallback(
    (newSeason: string) => {
      if (onSeasonChange) {
        const numSeason = parseInt(newSeason, 10)
        onSeasonChange(Number.isNaN(numSeason) ? null : numSeason)
      } else {
        const params = new URLSearchParams(searchParams.toString())
        params.set('season', newSeason)
        router.push(`${pathname}?${params.toString()}${window.location.hash}`)
      }
    },
    [onSeasonChange, searchParams, router, pathname]
  )

  // Precedence (the server `currentSeason` can be stale): `selectedSeason` prop,
  // then URL ?season=, then availableSeasons[0], then `currentSeason` while empty.
  const urlSeason = searchParams.get('season')
  const resolvedSeasonValue =
    selectedSeason != null
      ? String(selectedSeason)
      : urlSeason
        ? urlSeason
        : (availableSeasons[0] ?? currentSeason ?? '')
  const seasonOptions = useMemo(() => {
    const options = [...availableSeasons]
    if (resolvedSeasonValue && !options.includes(resolvedSeasonValue)) {
      options.unshift(resolvedSeasonValue)
    }
    return options
  }, [availableSeasons, resolvedSeasonValue])

  const picker = useRef<HTMLSelectElement>(null)
  const returnFocus = useRef(false)
  const unavailable = seasons === null || isError
  useLayoutEffect(() => {
    if (returnFocus.current && picker.current) {
      returnFocus.current = false
      picker.current.focus({ preventScroll: true })
    }
  }, [unavailable, loading])
  // Keep the header width stable while fetching the list.
  const width = compact ? 'w-22 sm:max-lg:w-34 xl:w-34' : 'w-24'
  const empty = seasonOptions.length === 0
  const label = resolvedSeasonValue ? 'Season ' + resolvedSeasonValue : 'Season'
  const retryLabel = resolvedSeasonValue
    ? 'S' + resolvedSeasonValue + ' Retry loading seasons'
    : 'Retry loading seasons'
  const focus =
    'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--text-primary)'
  const prefix = compact && (
    <span
      aria-hidden
      className="pointer-events-none absolute left-2.5 z-10 text-sm font-medium text-primary-wh40k"
    >
      S<span className="hidden sm:max-lg:inline xl:inline">eason</span>
    </span>
  )
  return (
    <div
      className={
        compact
          ? 'relative inline-flex shrink-0 items-center'
          : 'flex items-center gap-2'
      }
    >
      <label
        htmlFor={loading ? undefined : pickerId}
        className={
          compact ? 'sr-only' : 'text-sm font-medium text-primary-wh40k'
        }
      >
        Season:
      </label>
      {unavailable ? (
        <button
          type="button"
          id={pickerId}
          aria-label={retryLabel}
          aria-busy={isFetching}
          aria-disabled={isFetching}
          title="Couldn’t load seasons. Try again."
          className={
            width +
            ' ' +
            focus +
            ' inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-(--warning) bg-(--card-bg) text-xs font-semibold tabular-nums text-primary-wh40k sm:max-lg:text-sm xl:text-sm hover:bg-(--hover-bg) aria-busy:cursor-wait motion-safe:aria-busy:animate-pulse'
          }
          onBlur={() => {
            returnFocus.current = false
          }}
          onClick={(event) => {
            if (isFetching) return
            returnFocus.current = event.currentTarget === document.activeElement
            void refetch()
          }}
        >
          {resolvedSeasonValue && (
            <span className="max-w-12 truncate">
              {'S' + resolvedSeasonValue + ' '}
            </span>
          )}
          <RefreshCw
            aria-hidden
            size={15}
            className={
              'hidden sm:max-lg:block xl:block ' +
              (isFetching ? 'motion-safe:animate-spin' : '')
            }
          />
          <span>Retry</span>
        </button>
      ) : loading ? (
        <span
          className={
            width +
            ' inline-flex h-11 items-center justify-center rounded-lg border border-(--card-border) bg-(--card-bg) text-sm font-semibold tabular-nums text-primary-wh40k'
          }
          role="status"
          aria-busy="true"
        >
          <span className="sr-only">Loading seasons</span>
          <span
            aria-hidden
            className="max-w-full truncate animate-pulse motion-reduce:animate-none"
          >
            {resolvedSeasonValue ? 'S' + resolvedSeasonValue : '…'}
          </span>
        </span>
      ) : (
        <div className="relative inline-flex items-center">
          {prefix}
          <select
            ref={picker}
            id={pickerId}
            value={resolvedSeasonValue}
            title={empty ? 'No seasons available' : label}
            disabled={empty}
            onChange={(e) => handleSeasonChange(e.target.value)}
            className={
              width +
              ' ' +
              focus +
              ' h-11 shrink-0 appearance-none rounded-lg border border-(--card-border) bg-(--card-bg) bg-none text-sm font-semibold text-primary-wh40k tabular-nums [--select-arrow-space:1.625rem] enabled:cursor-pointer enabled:hover:bg-(--hover-bg) ' +
              (compact ? 'pl-5 sm:max-lg:pl-17 xl:pl-17' : 'pl-3')
            }
          >
            {empty && <option value="">—</option>}
            {seasonOptions.map((season) => (
              <option key={season} value={season}>
                {season}
              </option>
            ))}
          </select>
          {!empty && (
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute right-2 size-4 text-primary-wh40k"
            />
          )}
        </div>
      )}
    </div>
  )
}
