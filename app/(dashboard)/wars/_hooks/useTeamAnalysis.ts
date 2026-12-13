import { useQuery } from '@tanstack/react-query'
import { teamReport, type TeamRequest } from '@/app/lib/war/team-analysis'

export function useTeamAnalysis(guildCode: string, request: TeamRequest) {
  return useQuery({
    queryKey: [
      'guild-attack-team',
      guildCode,
      request.seasonCount,
      [...request.heroKeys].sort()
    ],
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/wars/analytics/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal
      })
      if (!response.ok) throw new Error('Guild attacks could not be loaded')
      const body = await response.json()
      return teamReport.parse(body.analysis)
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: false
  })
}
