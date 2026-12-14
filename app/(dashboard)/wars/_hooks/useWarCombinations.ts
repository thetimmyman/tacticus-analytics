import { useMemo } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useHeroCatalog } from '@/app/lib/catalogs'
import {
  combinationUrl,
  readReport,
  resolveReport,
  type Choice,
  type Side
} from '../_components/combinations'
import { EMPTY_WAR_META_FILTERS } from './warMetaFilters'

export function useWarCombinations(side: Side, choice: Choice) {
  const { data: catalog } = useHeroCatalog()
  const url = combinationUrl(side, choice)
  const result = useQuery({
    queryKey: ['warCombinations', url],
    queryFn: async ({ signal }) => {
      const response = await fetch(url, { signal })
      if (!response.ok) throw new Error('Could not load team results')
      return readReport(await response.json(), choice.size)
    },
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000
  })
  // Keep valid options in the selects, but never show the previous period's
  // results under the new heading.
  const source = result.isPlaceholderData ? undefined : result.data?.teams
  const teams = useMemo(
    () => (source && catalog ? resolveReport(source, catalog) : source),
    [catalog, source]
  )
  return {
    teams,
    filters: result.data?.filters ?? EMPTY_WAR_META_FILTERS,
    pending: result.isPending || result.isPlaceholderData,
    retry: () => void result.refetch(),
    refreshing: result.isFetching,
    failed: result.isError
  }
}
