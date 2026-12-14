import { z } from 'zod'

export const intervalMs = 86_400_000
const count = z.number().int().nonnegative()
const rate = count.max(100)
const instant = z.iso.datetime()
const bucket = z.object({
  date: z.iso.date(),
  from: instant,
  until: instant,
  count
})
const group = z.object({ active: count, total: count, rate })
const guild = z.object({
  guild_code: z.string(),
  display_name: z.string().nullable(),
  cluster_code: z.string().nullable()
})

const schema = z.object({
  summary: z.object({
    asOf: instant,
    totalClaimedUsers: count,
    activeCount: count,
    inactiveCount: count,
    unrecordedCount: count,
    activityRate: rate,
    daysBack: count.min(1).max(365)
  }),
  dailyActivity: z.array(bucket),
  guildActivity: z.array(
    group.extend({ guild_code: z.string(), guild_name: z.string() })
  ),
  roleActivity: z.array(group.extend({ role: z.string() })),
  clusterActivity: z.array(
    group.extend({ cluster: z.string(), name: z.string() })
  ),
  filters: z.object({
    guilds: z.array(guild),
    clusters: z.array(z.string()),
    clusterNames: z.record(z.string(), z.string()),
    roles: z.array(z.string())
  })
})
export type ProfileActivity = z.infer<typeof schema>
export type ActivityInterval = z.infer<typeof bucket>
export type ActivityFilters = ProfileActivity['filters']

export function parseActivity(value: unknown) {
  const data = schema.parse(value)
  const {
    asOf,
    activeCount,
    inactiveCount,
    totalClaimedUsers,
    daysBack,
    unrecordedCount
  } = data.summary
  const end = Date.parse(asOf)
  if (
    activeCount + inactiveCount !== totalClaimedUsers ||
    unrecordedCount > inactiveCount ||
    data.dailyActivity.length !== daysBack ||
    data.dailyActivity.some(
      ({ from, until }, index) =>
        Date.parse(from) !== end - (daysBack - index) * intervalMs ||
        Date.parse(until) !== end - (daysBack - index - 1) * intervalMs
    ) ||
    data.dailyActivity.reduce((n, d) => n + d.count, 0) !== activeCount
  )
    throw new Error('Incomplete activity report')
  for (const rows of [
    data.guildActivity,
    data.roleActivity,
    data.clusterActivity
  ]) {
    if (
      rows.some((row) => row.active > row.total) ||
      rows.reduce((n, r) => n + r.active, 0) !== activeCount ||
      rows.reduce((n, r) => n + r.total, 0) !== totalClaimedUsers
    )
      throw new Error('Incomplete activity groups')
  }
  return data
}
export const countFormat = new Intl.NumberFormat('en-US')
export const stampFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short'
})
export function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
export function activityShare(active: number, total: number) {
  if (!total) return '—'
  const pct = (active / total) * 100
  if (active && pct < 0.1) return '<0.1%'
  if (active < total && pct > 99.9) return '>99.9%'
  return Math.round(pct * 10) / 10 + '%'
}
