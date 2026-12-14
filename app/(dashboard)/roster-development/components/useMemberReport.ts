import { useQuery } from '@tanstack/react-query'
import {
  type MemberGapsResponse,
  type ScoringConfigResponse,
  reportKey
} from './member-gap-analysis-shared'
import { RosterAccessError } from './roster-development-model'

const root = '/api/roster-development/'
export function useMemberReport(guild: string, season: string) {
  return useQuery({
    queryKey: [...reportKey(guild), season],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (season) params.set('season', season)
      const response = await fetch(
        root + 'member-gaps' + (params.size ? '?' + params : ''),
        { signal, cache: 'no-store' }
      )
      if (response.status === 401 || response.status === 403)
        throw new RosterAccessError()
      if (!response.ok) throw new Error('No scores')
      const report: MemberGapsResponse = await response.json()
      if (report.guild_code !== guild || (season && report.season !== season))
        throw new Error('Selection changed')
      return report
    },
    retry: false,
    staleTime: 300000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  })
}

export const configKey = (guild: string) =>
  ['roster-development', 'rules', guild] as const
export class RulesConflict extends Error {}
export async function scoringRules(guild: string, init: RequestInit) {
  const response = await fetch(root + 'scoring-config', {
    ...init,
    cache: 'no-store'
  })
  if (response.status === 409) throw new RulesConflict()
  if (response.status === 401 || response.status === 403)
    throw new RosterAccessError()
  if (!response.ok) throw new Error('Scoring settings unavailable')
  const config: ScoringConfigResponse = await response.json()
  if (
    config.guild_code !== guild ||
    !config.config ||
    config.updated_at === undefined
  )
    throw new Error('Scoring settings changed')
  return config
}
