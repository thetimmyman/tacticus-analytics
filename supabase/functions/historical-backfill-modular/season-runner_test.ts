import { deepStrictEqual as assertEquals } from 'node:assert'
import { providerHoldResponse } from '../_shared/response-helpers.ts'
import { runSeasons } from './season-runner.ts'

const logger = { info: () => {}, error: () => {} }

function completed(season: number) {
  return {
    success: true,
    season,
    historical: { requestedSeason: season },
    stats: {
      totalEntries: 2,
      finalValidEntries: 2,
      processedEntries: 2,
      upsertedEntries: 2,
      errorEntries: 0
    }
  }
}

function httpError(context: Response) {
  return { message: 'Edge Function returned a non-2xx status code', context }
}

Deno.test(
  'a provider rate limit ends the run without asking again',
  async () => {
    const asked: number[] = []
    const run = await runSeasons(
      [99, 98, 97, 96],
      (season) => {
        asked.push(season)
        return Promise.resolve(
          season === 99
            ? { data: completed(season), error: null }
            : { data: null, error: httpError(providerHoldResponse(900)) }
        )
      },
      logger
    )
    assertEquals(asked, [99, 98])
    assertEquals(run.retryAfterSeconds, 900)
    assertEquals(run.authError, false)
    assertEquals(run.totalInserted, 2)
    assertEquals(
      run.results.map((result) => result.success),
      [true, false, false, false]
    )
  }
)

Deno.test('a rejected key still ends the run', async () => {
  const asked: number[] = []
  const run = await runSeasons(
    [99, 98],
    (season) => {
      asked.push(season)
      return Promise.resolve({
        data: { error: 'API returned 401: Unauthorized' },
        error: null
      })
    },
    logger
  )
  assertEquals(asked, [99])
  assertEquals(run.authError, true)
  assertEquals(run.retryAfterSeconds, undefined)
})

Deno.test('an ordinary failure still moves on to the next season', async () => {
  const asked: number[] = []
  const run = await runSeasons(
    [99, 98, 97],
    (season) => {
      asked.push(season)
      if (season === 98) return Promise.reject(new Error('synthetic failure'))
      return Promise.resolve(
        season === 99
          ? {
              data: null,
              error: httpError(new Response(null, { status: 502 }))
            }
          : { data: completed(season), error: null }
      )
    },
    logger
  )
  assertEquals(asked, [99, 98, 97])
  assertEquals(run.retryAfterSeconds, undefined)
  assertEquals(
    run.results.map((result) => result.success),
    [false, false, true]
  )
})
