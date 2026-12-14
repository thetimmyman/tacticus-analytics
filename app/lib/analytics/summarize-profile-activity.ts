import {
  intervalMs,
  type ProfileActivity
} from '@/app/lib/analytics/profile-activity'
import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'

type Counts = { active: number; total: number }
function record(groups: Map<string, Counts>, key: string, active: boolean) {
  const counts = groups.get(key) ?? { active: 0, total: 0 }
  counts.total++
  if (active) counts.active++
  groups.set(key, counts)
}
function rate({ active, total }: Counts) {
  return total ? Math.round((active / total) * 100) : 0
}
function breakdown<T>(
  groups: Map<string, Counts>,
  describe: (key: string) => T
) {
  return Array.from(groups, ([key, counts]) => ({
    ...describe(key),
    ...counts,
    rate: rate(counts)
  })).sort((a, b) => b.active - a.active || b.total - a.total)
}

type Guild = ProfileActivity['filters']['guilds'][number]
type Profile = {
  last_active_at: string | null
  guild_code: string | null
  role: string | null
}

export function summarizeActivity({
  profiles,
  configs,
  guilds,
  names,
  daysBack,
  now
}: {
  profiles: Profile[]
  configs: Guild[]
  guilds: Guild[]
  names: { cluster_code: string; display_name: string | null }[]
  daysBack: number
  now: number
}): ProfileActivity {
  const byGuild = new Map(configs.map((g) => [g.guild_code, g]))
  const byCluster = new Map(
    names.map((c) => [c.cluster_code, c.display_name?.trim()])
  )
  function clusterName(code: string) {
    const name = byCluster.get(code)
    if (name && !isGuildUuid(name)) return name
    return isGuildUuid(code) ? 'Cluster' : code
  }
  const clusters = Array.from(
    new Set(guilds.flatMap((g) => (g.cluster_code ? [g.cluster_code] : [])))
  )
  // Each profile supplies just one instant. Partition the entire rolling
  // window into consecutive 24-hour intervals, including now in the last.
  const cutoff = now - daysBack * intervalMs
  const dailyActivity = Array.from({ length: daysBack }, (_, index) => {
    const start = cutoff + index * intervalMs
    const from = new Date(start).toISOString()
    return {
      date: from.slice(0, 10),
      from,
      until: new Date(start + intervalMs).toISOString(),
      count: 0
    }
  })
  const guildGroups = new Map<string, Counts>()
  const roleGroups = new Map<string, Counts>()
  const clusterGroups = new Map<string, Counts>()
  let activeCount = 0
  let unrecordedCount = 0
  for (const profile of profiles) {
    const seen = Date.parse(profile.last_active_at ?? '')
    const recorded = Number.isFinite(seen) && seen <= now
    const active = recorded && seen >= cutoff
    if (!recorded) unrecordedCount++
    if (active) {
      const bin =
        dailyActivity[
          Math.min(daysBack - 1, Math.floor((seen - cutoff) / intervalMs))
        ]
      if (!bin) throw new Error('Missing activity interval')
      bin.count++
      activeCount++
    }
    const guild = profile.guild_code || 'Unknown'
    record(guildGroups, guild, active)
    record(roleGroups, profile.role || 'Unknown', active)
    record(
      clusterGroups,
      byGuild.get(guild)?.cluster_code || 'No Cluster',
      active
    )
  }
  const totalClaimedUsers = profiles.length
  return {
    summary: {
      asOf: new Date(now).toISOString(),
      totalClaimedUsers,
      activeCount,
      inactiveCount: totalClaimedUsers - activeCount,
      unrecordedCount,
      activityRate: rate({ active: activeCount, total: totalClaimedUsers }),
      daysBack
    },
    dailyActivity,
    guildActivity: breakdown(guildGroups, (guild_code) => ({
      guild_code,
      guild_name:
        guild_code === 'Unknown'
          ? 'Unknown'
          : formatGuildDisplayLabel(byGuild.get(guild_code), guild_code)
    })),
    roleActivity: breakdown(roleGroups, (role) => ({ role })),
    clusterActivity: breakdown(clusterGroups, (cluster) => ({
      cluster,
      name: clusterName(cluster)
    })),
    filters: {
      guilds,
      clusters,
      clusterNames: Object.fromEntries(
        clusters.map((c) => [c, clusterName(c)])
      ),
      roles: ['leader', 'officer', 'member']
    }
  }
}
