'use client'

import { z } from 'zod'
import { Button, Panel, Stat } from '@tacticus/ui-kit'
import { countFormat, stampFormat } from '@/app/lib/analytics/profile-activity'
import { useAdminRead } from './useAdminRead'

const count = z.number().int().nonnegative()
const snapshot = z.object({
  cachedAt: z.iso.datetime(),
  summary: z.object({
    registered_users: count,
    clusters_with_guilds: count,
    distinct_guilds_battle: count,
    player_mappings: count,
    distinct_players_battle: count,
    boss_battle_records: count,
    guild_war_battles: count
  })
})
const parseTotals = (value: unknown) => snapshot.parse(value)
const metrics = [
  ['boss_battle_records', 'Raid records'],
  ['guild_war_battles', 'War battles'],
  ['distinct_guilds_battle', 'Guilds in raids'],
  ['distinct_players_battle', 'Players in raids'],
  ['registered_users', 'Registered accounts'],
  ['player_mappings', 'Profile mappings'],
  ['clusters_with_guilds', 'Active clusters with guilds']
] as const

export function PlatformSummaryChart() {
  const { data, failed, refresh } = useAdminRead(
    '/api/admin/platform-summary',
    parseTotals
  )
  return (
    <Panel
      title="Platform totals"
      meta="All-time counts across the platform. Activity filters don’t apply."
    >
      {failed ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 text-sm"
        >
          <span>Couldn’t load the platform totals.</span>
          <Button
            variant="outline"
            className="min-h-11 text-sm"
            onClick={refresh}
          >
            Retry platform totals
          </Button>
        </div>
      ) : data ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:grid-cols-4">
            {metrics.map(([key, label]) => (
              <Stat
                key={key}
                label={label}
                size="lg"
                value={countFormat.format(data.summary[key])}
              />
            ))}
          </div>
          <p className="text-xs text-secondary-wh40k">
            Snapshot from{' '}
            <time dateTime={data.cachedAt}>
              {stampFormat.format(Date.parse(data.cachedAt))}
            </time>{' '}
            · Cached for up to five minutes
          </p>
        </div>
      ) : (
        <p role="status" className="text-sm">
          Loading platform totals…
        </p>
      )}
    </Panel>
  )
}
