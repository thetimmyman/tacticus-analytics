import 'server-only'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  logDiscordWebhookDelivery,
  postToWebhook,
  WebhookDeliveryError
} from '@/app/lib/discord/webhook-service'
import { loadWebhookUrlById } from '@/app/lib/webhooks/webhook-url-lookup'

// Without an answer, or with a gateway timeout, the ping may have arrived.
const refused = (status: number | null) =>
  status !== null && status >= 400 && status !== 504

export async function sendSeasonReminders(db: TypedSupabaseClient) {
  const counts = { posted: 0, failed: 0 }
  const deadline = Date.now() + 9 * 60_000
  while (Date.now() < deadline) {
    const { data, error } = await db.rpc('claim_season_end_reminder')
    if (error) throw error
    const claim = data[0]
    if (!claim) break
    const end = Date.parse(claim.ends_at)
    const role = claim.role_id
    let attempted = false
    try {
      const url = await loadWebhookUrlById(claim.webhook_id)
      if (!url || !(end > Date.now())) continue
      const stamp = Math.floor(end / 1000)
      attempted = true
      const result = await postToWebhook(
        url,
        {
          content:
            (role ? '<@&' + role + '> ' : '') +
            '**Guild Raid season ' +
            claim.season_id +
            ': new battles close <t:' +
            stamp +
            ':R>** (<t:' +
            stamp +
            ':f>). Use your remaining tokens and bombs!',
          allowed_mentions: { parse: [], roles: role ? [role] : [] }
        },
        {
          retries: 0,
          queueOnCircuitOpen: false,
          timeoutMs: 10_000,
          threadId: claim.thread_id,
          guildCode: claim.guild_code,
          webhookType: 'season_end',
          logDelivery: logDiscordWebhookDelivery
        }
      )
      if (result.ok) {
        counts.posted++
        continue
      }
      counts.failed++
      // No attempts: the sender held it back, so nobody was pinged.
      if (result.attempts > 0 && !refused(result.status)) continue
    } catch (error) {
      counts.failed++
      const status = error instanceof WebhookDeliveryError ? error.status : null
      if (attempted && !refused(status)) continue
    }
    const { error: retryError } = await db
      .from('season_end_reminders')
      .update({ retry: true })
      .eq('guild_code', claim.guild_code)
      .eq('season_id', claim.season_id)
    if (retryError) throw retryError
  }
  return counts
}
