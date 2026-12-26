'use client'

import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import { loadVOTLWData } from '../load-awards'

export type { VOTLWData } from '../load-awards'

export const fetchVOTLWData = (selectedGuild: string, selectedSeason: string) =>
  loadVOTLWData(dbClient(), selectedGuild, selectedSeason)

export function useVOTLWData(selectedGuild: string, selectedSeason: string) {
  return useQuery({
    queryKey: ['votlw-data', selectedGuild, selectedSeason],
    queryFn: () => fetchVOTLWData(selectedGuild, selectedSeason),
    enabled: Boolean(selectedGuild && selectedSeason),
    staleTime: 30000,
    gcTime: 5 * 60 * 1000
  })
}
