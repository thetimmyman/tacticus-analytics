import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import type {
  ClusterGuildSummary,
  ClusterSummary,
  ClusterSetupIssue,
  OnboardingJobStatus
} from '@tacticus/app-core/onboarding.types'
import { createComponentLogger } from '@/app/lib/logging'

const logger = createComponentLogger('onboarding.cluster-progress')
const columns =
  'id,cluster_code,display_name,description,onboarding_completed,created_by'
type Result = {
  cluster: ClusterSummary | null
  clusterGuilds: ClusterGuildSummary[]
  clusterIssue: ClusterSetupIssue | null
}

function validStatus(status: string): status is OnboardingJobStatus {
  return (
    status === 'queued' ||
    status === 'processing' ||
    status === 'completed' ||
    status === 'failed'
  )
}

async function latestImports(
  client: TypedSupabaseClient,
  guilds: ClusterGuildSummary[]
) {
  const pending = new Map(guilds.map((guild) => [guild.guild_code, guild]))
  // The newest page may be all retries of one guild. Remove every guild
  // we resolved before reading again so even a small server page is enough.
  while (pending.size) {
    const size = pending.size
    const { data, error } = await client
      .from('onboarding_jobs')
      .select('guild_code,status,attempts,max_attempts,updated_at')
      .in('guild_code', [...pending.keys()])
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(size)
    if (error || !data) throw error ?? new Error('Missing import results')
    if (!data.length) return
    for (const row of data) {
      if (!row.guild_code) continue
      const guild = pending.get(row.guild_code)
      if (!guild) continue
      if (!validStatus(row.status)) throw new Error('Unknown import status')
      guild.job = {
        status: row.status,
        attempts: row.attempts,
        max_attempts: row.max_attempts,
        updated_at: row.updated_at
      }
      pending.delete(row.guild_code)
    }
    if (size === pending.size) throw new Error('Missing guild for import')
  }
}

// Both callers check membership and leader intent first. The fallback
// cluster comes only from the account's current server-side profile.
export async function readSetupCluster(
  client: TypedSupabaseClient,
  userId: string,
  profileCode?: string | null
): Promise<Result> {
  const result: Result = {
    cluster: null,
    clusterGuilds: [],
    clusterIssue: null
  }
  let part: ClusterSetupIssue = 'cluster'
  try {
    const owned = await client
      .from('clusters')
      .select(columns)
      .eq('created_by', userId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
    if (owned.error) throw owned.error
    let row = owned.data
    if (!row && profileCode) {
      const linked = await client
        .from('clusters')
        .select(columns)
        .eq('cluster_code', profileCode)
        .maybeSingle()
      if (linked.error) throw linked.error
      row = linked.data
    }
    if (!row?.cluster_code) return result
    result.cluster = {
      id: row.id,
      cluster_code: row.cluster_code,
      display_name: row.display_name || row.cluster_code,
      description: row.description || null,
      onboarding_completed: row.onboarding_completed ?? null,
      can_requeue: row.created_by === userId
    }
    part = 'guilds'
    // The next read often follows adding a guild. Use the current list
    // rather than a cached directory, and distinguish errors from no guilds.
    const { data, error } = await client
      .from('guild_config')
      .select('guild_code,display_name,enabled,onboarding_completed')
      .eq('cluster_code', row.cluster_code)
      .order('display_name', { ascending: true })
    if (error || !data) throw error ?? new Error('Missing cluster guilds')
    result.clusterGuilds = data.flatMap((guild) =>
      guild.guild_code
        ? [
            {
              guild_code: guild.guild_code,
              display_name: guild.display_name || null,
              enabled: guild.enabled,
              onboarding_completed: guild.onboarding_completed,
              job: null
            }
          ]
        : []
    )
    part = 'imports'
    await latestImports(client, result.clusterGuilds)
  } catch (error) {
    result.clusterIssue = part
    logger.warn(
      { err: error, part },
      'Unable to read setup progress for a cluster'
    )
  }
  return result
}
