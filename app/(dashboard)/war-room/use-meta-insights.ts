'use client'

import { useQuery } from '@tanstack/react-query'
import {
  parseMetaSnapshot,
  type MetaInsightsSnapshot
} from '@/app/lib/war/meta-insights/meta-insights'

/**
 * Live meta counts (public.war_meta_insights, rebuilt hourly from recorded
 * battles). Null until loaded, or when none have been built yet.
 */
export function useMetaInsights() {
  return useQuery({
    queryKey: ['war-room-meta-insights'],
    queryFn: async (): Promise<MetaInsightsSnapshot | null> => {
      const response = await fetch('/api/guild-war/war-room/meta-insights')
      if (!response.ok) throw new Error('Failed to load meta insights')
      const body = (await response.json()) as { snapshot?: unknown }
      return parseMetaSnapshot(body.snapshot)
    },
    staleTime: 10 * 60 * 1000
  })
}
