'use client'

import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { castRpcResult } from '@tacticus/app-core/database-extensions'
import { dbClient } from '@/app/lib/db/client'
import { useDebounce } from '@/app/hooks/useDebounce'
import type { RaidTeamDefinition } from '@/app/lib/constants/guild-raid-teams'
import type { RosterVerificationSummary } from '@/app/lib/player/roster-snapshot-store'
import type { PlayerTokenInfo } from '../guild-teams-shared'
import type { GuildTeamRosterEntry } from '../types'

const rosterScope = (guild: string, local: boolean) =>
  ['teamRoster', local ? 'local' : 'guild', guild] as const
const interval = 60000

// Changing the team changes the query key immediately, including during
// debounce. Late responses can only populate the team they belong to.
export function useTeamRoster(
  team: RaidTeamDefinition,
  guild: string,
  local: boolean
) {
  const queryClient = useQueryClient()
  const units = team.heroes.map((hero) => hero.unitId)
  const selection = JSON.stringify(units)
  const stableSelection = useDebounce(selection, 500)
  const waiting = team.id === 'custom' && selection !== stableSelection
  const active = units.length > 0 && !waiting
  const roster = useQuery({
    queryKey: [...rosterScope(guild, local), team.id, units],
    queryFn: async () => {
      const { data, error } = await dbClient().rpc('get_guild_team_roster', {
        p_guild_code: guild,
        p_unit_ids: units
      })
      if (error) throw error
      return castRpcResult<GuildTeamRosterEntry[]>(data) ?? []
    },
    enabled: active,
    gcTime: 0,
    refetchInterval: interval,
    refetchOnWindowFocus: 'always',
    retry: false
  })
  const verification = useQuery({
    queryKey: ['rosterVerification', guild],
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/guild-teams/freshness', {
        cache: 'no-store',
        signal
      })
      if (!response.ok) return null
      const data: RosterVerificationSummary & { available?: boolean } =
        await response.json()
      return data?.available ? data : null
    },
    enabled: active && !local,
    refetchInterval: interval,
    refetchOnWindowFocus: 'always',
    retry: false
  })
  const tokens = useQuery({
    queryKey: ['teamTokenStatus', guild],
    queryFn: async ({ signal }) => {
      const response = await fetch(
        '/api/guild-teams/tokens?guild=' + encodeURIComponent(guild),
        { signal }
      )
      const rows: PlayerTokenInfo[] = response.ok ? await response.json() : []
      const map = new Map<string, PlayerTokenInfo>()
      if (Array.isArray(rows))
        for (const row of rows) {
          if (!row.display_name) continue
          map.set(row.display_name, row)
          map.set('norm:' + row.display_name.trim().toLowerCase(), row)
        }
      return map
    },
    enabled: !local,
    refetchOnWindowFocus: false,
    retry: false
  })
  const previousGuild = useRef<string | null>(null)
  useEffect(() => {
    if (local || previousGuild.current === guild) return
    previousGuild.current = guild
    // The existing one-time backfill can complete after the selection changes.
    // Revalidate active requests only. Never reapply an earlier team's data.
    void fetch('/api/guild-teams/backfill', { method: 'POST' })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((result: { processed?: number } | null) => {
        if (result?.processed && result.processed > 0)
          void queryClient.invalidateQueries({
            queryKey: rosterScope(guild, false)
          })
      })
      .catch(() => undefined)
  }, [local, guild, queryClient])

  function refresh() {
    if (!active) return
    void roster.refetch()
    if (!local) {
      void verification.refetch()
      void tokens.refetch()
    }
  }
  return {
    rows: active ? roster.data : undefined,
    busy: units.length > 0 && (waiting || roster.isPending),
    refreshing: active && roster.isFetching && !roster.isPending,
    failed: active && roster.isError,
    verification: !local && !verification.isError ? verification.data : null,
    tokens: !local && !tokens.isError ? tokens.data : undefined,
    refresh
  }
}
