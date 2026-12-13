'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import type { AvatarFrame } from '@/app/lib/utils/avatar'
import { useHeroCatalog } from '@/app/lib/catalogs'
import {
  usePlayerRoster as useSharedPlayerRoster,
  type RosterHero
} from '@/app/lib/hooks/shared'

export interface WarLineup {
  id: string
  user_id: string
  guild_code: string
  lineup_type: 'defensive' | 'offensive'
  lineup_name: string
  slot_number: number
  heroes: string[]
  machine_of_war: string | null
  notes: string | null
  created_at: string | null
  updated_at: string | null
}

export interface HeroMapping {
  unit_id: string
  display_name: string | null
  web_icon_url: string | null
  category: string | null
  engineId?: string | null
}

export type RosterUnit = RosterHero

export function useHeroMappings() {
  const heroCatalogQuery = useHeroCatalog()
  const data = useMemo<HeroMapping[]>(() => {
    const heroes = heroCatalogQuery.data?.getAll() ?? []
    return heroes.map((hero) => ({
      unit_id: hero.unitId,
      display_name: hero.displayName,
      engineId: hero.engineId,
      web_icon_url: hero.iconUrl || null,
      category:
        hero.category === 'mow'
          ? 'MOW'
          : hero.category === 'hero'
            ? 'Hero'
            : null
    }))
  }, [heroCatalogQuery.data])

  return {
    ...heroCatalogQuery,
    data
  }
}

export function useAvatarFrames() {
  const supabase = dbClient()

  return useQuery({
    queryKey: ['avatar-frames'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('player_avatar_frames')
        .select('avatar_id, icon_url')

      if (error) throw error
      return (data as unknown as AvatarFrame[]) || []
    },
    staleTime: 24 * 60 * 60 * 1000
  })
}

export function usePlayerRoster() {
  const roster = useSharedPlayerRoster()

  return {
    data: roster.heroes as RosterUnit[],
    isLoading: roster.isLoading,
    error: roster.error,
    refetch: roster.refetch
  }
}
