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
  /** Set when a rate limit or our daily reset pause ended the run early. */
  retryAfterSeconds?: number
  /** Set when the daily reset pause ended the run, so nothing failed. */
  resetPauseUntil?: string
}

async function askedToWait(
  context: unknown
): Promise<Pick<SeasonRun, 'retryAfterSeconds' | 'resetPauseUntil'>> {
  if (!(context instanceof Response)) return {}
  const seconds = Number(context.headers.get('retry-after'))
  if (!(seconds > 0)) return {}
  const body = (await context.json().catch(() => null)) as {
    reset_pause_until?: unknown
  } | null
  const until = body?.reset_pause_until
  return {
    retryAfterSeconds: seconds,
    ...(typeof until === 'string' && { resetPauseUntil: until })
  }
}

function skipReason(run: SeasonRun): string {
  if (run.authError) return 'Skipped due to auth error on previous season'
  return run.resetPauseUntil
    ? 'Skipped: requests are paused around the daily server reset'
    : 'Skipped: the provider is limiting requests'
}

/**
 * Syncs seasons one at a time. A rejected key, a provider rate limit or the
 * daily reset pause would meet every later season too, so each of them ends the
 * run without more requests.
 */
export async function runSeasons(
  seasons: readonly number[],
  invokeSeason: (season: number) => Promise<InvokeResult>,
  logger: { info: (msg: string) => void; error: (msg: string) => void }
): Promise<SeasonRun> {
  const run: SeasonRun = { results: [], totalInserted: 0, authError: false }

  for (const season of seasons) {
    if (run.authError || run.retryAfterSeconds !== undefined) {
      run.results.push({ season, success: false, error: skipReason(run) })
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
        Object.assign(run, await askedToWait(error.context))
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
