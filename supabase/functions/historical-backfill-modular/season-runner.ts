import { isCompleteHistoricalSync } from '../_shared/sync-completeness.ts'

export interface SeasonResult {
  season: number
  success: boolean
  entries?: number
  error?: string
  executionTimeMs?: number
}

interface InvokeResult {
  data: {
    error?: string
    stats?: { finalValidEntries?: number }
    validation?: { isValid?: boolean }
  } | null
  /** A function error carries its HTTP response as `context`. */
  error: { message: string; context?: unknown } | null
}

export interface SeasonRun {
  results: SeasonResult[]
  totalInserted: number
  authError: boolean
  /** Set when the provider's rate limit ended the run early. */
  retryAfterSeconds?: number
}

function askedToWait(context: unknown): number | undefined {
  if (!(context instanceof Response)) return undefined
  const seconds = Number(context.headers.get('retry-after'))
  return seconds > 0 ? seconds : undefined
}

/**
 * Syncs seasons one at a time. A rejected key or a provider rate limit would
 * meet every later season too, so either one ends the run without more requests.
 */
export async function runSeasons(
  seasons: readonly number[],
  invokeSeason: (season: number) => Promise<InvokeResult>,
  logger: { info: (msg: string) => void; error: (msg: string) => void }
): Promise<SeasonRun> {
  const run: SeasonRun = { results: [], totalInserted: 0, authError: false }

  for (const season of seasons) {
    if (run.authError || run.retryAfterSeconds !== undefined) {
      run.results.push({
        season,
        success: false,
        error: run.authError
          ? 'Skipped due to auth error on previous season'
          : 'Skipped: the provider is limiting requests'
      })
      continue
    }

    const seasonStart = Date.now()
    const fail = (error: string) =>
      run.results.push({
        season,
        success: false,
        error,
        executionTimeMs: Date.now() - seasonStart
      })
    logger.info(`Fetching season ${season}...`)

    try {
      const { data, error } = await invokeSeason(season)

      if (error) {
        logger.error(`Season ${season} invocation failed: ${error.message}`)
        run.retryAfterSeconds = askedToWait(error.context)
        fail(error.message)
        continue
      }

      if (isCompleteHistoricalSync(data, season)) {
        const entries = data?.stats?.finalValidEntries || 0
        const executionTimeMs = Date.now() - seasonStart
        run.totalInserted += entries
        run.results.push({ season, success: true, entries, executionTimeMs })
        logger.info(
          `Season ${season}: ${entries} entries in ${executionTimeMs}ms`
        )
        continue
      }

      const errorMsg =
        data?.error || 'Historical season did not complete; retry required'
      if (
        errorMsg.includes('401') ||
        errorMsg.includes('403') ||
        data?.validation?.isValid === false
      ) {
        run.authError = true
        logger.error(`Auth error on season ${season}, stopping`)
      }
      fail(errorMsg)
    } catch (err) {
      logger.error(`Season ${season} exception: ${err}`)
      fail(String(err))
    }
  }

  return run
}
