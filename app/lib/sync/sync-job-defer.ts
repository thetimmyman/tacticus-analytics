import { createComponentLogger } from '@/app/lib/logging'
import type { ServiceSupabaseClient, SyncJob } from './worker-types'

const logger = createComponentLogger('lib.sync.job-defer')

interface DeferOptions {
  delayMs: number
  reason: string
  progress?: Record<string, unknown>
}

/**
 * Every write to a job replaces its whole progress, and this row may be the only
 * record of the guild's hold. Spread it first, so a newer hold wins; one that
 * has ended is ignored by the check below.
 */
export function carriedProviderHold(job: SyncJob): Record<string, unknown> {
  return job.providerHoldUntil === undefined
    ? {}
    : { provider_hold_until: job.providerHoldUntil }
}

export async function deferSyncJob(
  job: SyncJob,
  supabase: ServiceSupabaseClient,
  workerId: string,
  options: DeferOptions
): Promise<void> {
  const deferredAt = new Date()
  const scheduledFor = new Date(deferredAt.getTime() + options.delayMs)
  const { data: queueRow, error: attemptsError } = await supabase
    .from('sync_queue')
    .select('attempts')
    .eq('id', job.id)
    .eq('worker_id', workerId)
    .single()

  // Deferral must hand back the claim's attempt; without a readable count the
  // job would park pending at max_attempts, so let fail_job's retry path own it.
  if (attemptsError || typeof queueRow?.attempts !== 'number') {
    throw new Error(
      `Could not read attempts before deferral: ${attemptsError?.message ?? 'no attempts value'}`
    )
  }
  const attempts = Math.max(0, queueRow.attempts - 1)

  const { error } = await supabase
    .from('sync_queue')
    .update({
      status: 'pending',
      worker_id: null,
      started_at: null,
      scheduled_for: scheduledFor.toISOString(),
      updated_at: deferredAt.toISOString(),
      progress: {
        deferred: true,
        reason: options.reason,
        ...carriedProviderHold(job),
        ...options.progress,
        deferred_by: workerId,
        deferred_at: deferredAt.toISOString()
      },
      attempts
    })
    .eq('id', job.id)
    .eq('worker_id', workerId)

  if (error) {
    throw new Error(
      `Failed to defer job for ${options.reason}: ${error.message ?? 'Unknown error'}`
    )
  }

  logger.info(
    { guildCode: job.guild_code, jobId: job.id, scheduledFor },
    `[Worker ${workerId}] Deferred job ${job.id} for ${options.reason}`
  )
}

/**
 * Parks a job while Tacticus is still limiting its guild. A 429 covers the
 * whole key, so a hold recorded by any of the guild's jobs counts: this one
 * before a crash or reset, another type, or one that ran out of attempts.
 * Nothing is sent and the attempt is handed back.
 */
export async function deferForProviderHold(
  job: SyncJob,
  supabase: ServiceSupabaseClient,
  workerId: string
): Promise<boolean> {
  const now = Date.now()
  const { data, error } = await supabase
    .from('sync_queue')
    .select('held_until:progress->>provider_hold_until')
    .eq('guild_code', job.guild_code)
    .gt('progress->>provider_hold_until', new Date(now).toISOString())
    .in('status', ['pending', 'processing', 'failed'])
  // Unknown is not clear to send: the job fails here and backs off as usual.
  if (error) {
    throw new Error(`Could not read the provider hold: ${error.message}`)
  }
  const heldUntil = Math.max(
    0,
    ...(data ?? []).map((row) => Date.parse(String(row.held_until)) || 0)
  )
  if (heldUntil <= now) return false
  await deferSyncJob(job, supabase, workerId, {
    delayMs: heldUntil - now,
    reason: 'provider_hold',
    progress: { provider_hold_until: new Date(heldUntil).toISOString() }
  })
  return true
}
