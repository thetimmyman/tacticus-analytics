import 'server-only'

import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  logDiscordWebhookDelivery,
  postToWebhook
} from '@/app/lib/discord/webhook-service'
import { createComponentLogger } from '@/app/lib/logging'
import { sleep } from '@/app/lib/utils/async-timeout'
import { loadWebhookUrlById } from '@/app/lib/webhooks/webhook-url-lookup'
import { clusterRecap, guildRecap } from './recap'

const logger = createComponentLogger('season-recap')

type Outcome = 'posted' | 'empty' | 'rejected'
interface Claim {
  post_id: string
  season_id: number
  guild_code: string | null
  cluster_id: string | null
  webhook_id: string
  thread_id: string | null
  attempt: number
}

/** Discord no longer accepts this webhook, so trying again cannot help. */
const GONE = [401, 403, 404]
const UPLOAD_TIMEOUT_MS = 60_000
/** After two failures, send the results as text: the images may be the cause. */
const LAST_ATTEMPT_WITH_IMAGES = 2

async function deliver(
  db: TypedSupabaseClient,
  claim: Claim
): Promise<Outcome> {
  const url = await loadWebhookUrlById(claim.webhook_id)
  if (!url) return 'rejected'
  const images = claim.attempt <= LAST_ATTEMPT_WITH_IMAGES
  const recap = claim.guild_code
    ? await guildRecap(db, claim.guild_code, claim.season_id, images)
    : await clusterRecap(db, claim.cluster_id!, claim.season_id, images)
  if (!recap) return 'empty'
  const result = await postToWebhook(url, recap.payload, {
    files: recap.files,
    threadId: claim.thread_id,
    // A slow upload may still have arrived, so leave any repeat to a later run.
    retries: 0,
    timeoutMs: UPLOAD_TIMEOUT_MS,
    queueOnCircuitOpen: false,
    guildCode: claim.guild_code ?? undefined,
    webhookType: 'season_summary',
    logDelivery: logDiscordWebhookDelivery
  })
  if (result.ok) return 'posted'
  const badUrl = !result.status && result.error?.type === 'invalid_webhook'
  if (badUrl || GONE.includes(result.status ?? 0)) return 'rejected'
  throw new Error(
    result.status
      ? 'Discord answered ' + result.status
      : (result.error?.message ?? 'Discord did not answer')
  )
}

async function record(
  db: TypedSupabaseClient,
  id: string,
  change: { outcome: Outcome; finished_at: string } | { last_error: string }
) {
  // Losing this row would send a delivered recap again, so try a few times.
  for (let attempt = 1; ; attempt += 1) {
    const { error } = await db
      .from('season_recap_posts')
      .update(change)
      .eq('id', id)
    if (!error) return
    if (attempt === 3) throw error
    await sleep(attempt * 1000)
  }
}

/** Posts every recap that is due, one at a time, until the budget is spent. */
export async function sendSeasonRecaps(
  db: TypedSupabaseClient,
  budgetMs = 10 * 60_000
) {
  const counts = { posted: 0, empty: 0, rejected: 0, failed: 0 }
  const deadline = Date.now() + budgetMs
  while (Date.now() < deadline) {
    const { data, error } = await db.rpc('claim_season_recap_post')
    if (error) throw error
    const claim: Claim | undefined = data[0]
    if (!claim) break
    const context = {
      season: claim.season_id,
      scope: claim.guild_code ? 'guild' : 'cluster',
      attempt: claim.attempt
    }
    let outcome: Outcome
    try {
      outcome = await deliver(db, claim)
    } catch (failure) {
      const message =
        failure instanceof Error ? failure.message : 'Unknown error'
      counts.failed += 1
      logger.error({ ...context, error: message }, 'Season recap not sent')
      await record(db, claim.post_id, { last_error: message.slice(0, 500) })
      continue
    }
    counts[outcome] += 1
    logger.info({ ...context, outcome }, 'Season recap finished')
    await record(db, claim.post_id, {
      outcome,
      finished_at: new Date().toISOString()
    })
  }
  return counts
}
