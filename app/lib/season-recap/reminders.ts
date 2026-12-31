import 'server-only'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  logDiscordWebhookDelivery,
  postToWebhook
} from '@/app/lib/discord/webhook-service'
import { loadWebhookUrlById } from '@/app/lib/webhooks/webhook-url-lookup'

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
      // A timeout could mean Discord accepted the ping. Never repeat it blindly.
      if (!result.status || result.status < 400) continue
    } catch {
      counts.failed++
      if (attempted) continue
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
