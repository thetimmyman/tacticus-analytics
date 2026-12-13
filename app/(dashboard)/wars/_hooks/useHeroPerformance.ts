import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useHeroCatalog } from '@/app/lib/catalogs'
import { teamUnit, type Side } from '../_components/combinations'
import {
  heroUrl,
  readHeroResults,
  type HeroPeriod
} from '../_components/hero-results'

export function useHeroPerformance(
  guildCode: string,
  side: Side,
  period: HeroPeriod
) {
  const { data: catalog } = useHeroCatalog()
  const query = useQuery({
    queryKey: ['heroPerformance', guildCode, side, period],
    queryFn: async ({ signal }) => {
      const res = await fetch(heroUrl(side, period), { signal })
      if (!res.ok) throw new Error('Failed to fetch hero performance')
      return readHeroResults(await res.json())
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  })
  const data = useMemo(
    () =>
      query.data && catalog
        ? query.data.map((row) => ({
            ...row,
            unit: teamUnit(row.unit.id, catalog, row.unit.name)
          }))
        : query.data,
    [query.data, catalog]
  )
  return { ...query, data }
}
