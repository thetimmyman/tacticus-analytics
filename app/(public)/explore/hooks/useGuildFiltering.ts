import { useState, useEffect, useCallback, useMemo } from 'react'
import { useDebounce } from '@/app/hooks/useDebounce'
import type { GuildData } from '../types'

import {
  sorts,
  filterPublicGuilds,
  orderGuilds,
  type SortBy
} from '../explore-model'
export type { SortBy } from '../explore-model'

export function useGuildFiltering(guilds: GuildData[]) {
  const [selectedCluster, setSelectedCluster] = useState<string>('all')
  const [sortBy, setSortBy] = useState<SortBy>('ranking')
  const [expandedGuild, setExpandedGuild] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const laggedSearchQuery = useDebounce(searchQuery, 300)
  // Typing waits for a pause; an emptied box (or Reset) shows everything at once.
  const debouncedSearchQuery = searchQuery === '' ? '' : laggedSearchQuery
  const filterKey = `${selectedCluster}\0${debouncedSearchQuery}\0${sortBy}`
  const [pageState, setPageState] = useState({ page: 1, filterKey })
  const [itemsPerPage, setItemsPerPage] = useState(20)

  const setCurrentPage = useCallback(
    (next: number | ((prev: number) => number)) => {
      setPageState((prev) => {
        const base = prev.filterKey === filterKey ? prev.page : 1
        const nextPage = typeof next === 'function' ? next(base) : next
        return { page: nextPage, filterKey }
      })
    },
    [filterKey]
  )

  const handleSortChange = useCallback((value: string) => {
    if (Object.hasOwn(sorts, value)) setSortBy(value as SortBy)
  }, [])

  const clusters = Array.from(
    new Set(guilds.map((g) => g.cluster_code || 'Independent'))
  ).sort((a, b) => {
    if (a === 'Independent') return 1
    if (b === 'Independent') return -1
    return a.localeCompare(b)
  })

  const filteredGuilds = useMemo(
    () => filterPublicGuilds(guilds, selectedCluster, debouncedSearchQuery),
    [guilds, selectedCluster, debouncedSearchQuery]
  )
  const sortedGuilds = useMemo(
    () => orderGuilds(filteredGuilds, sortBy),
    [filteredGuilds, sortBy]
  )

  const requestedPage = pageState.filterKey === filterKey ? pageState.page : 1
  const totalPages = Math.ceil(sortedGuilds.length / itemsPerPage)
  const effectivePage =
    totalPages === 0 ? 1 : Math.min(Math.max(1, requestedPage), totalPages)
  const startIndex = (effectivePage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedGuilds = sortedGuilds.slice(startIndex, endIndex)

  useEffect(() => {
    if (pageState.filterKey !== filterKey || pageState.page !== effectivePage) {
      setPageState({ page: effectivePage, filterKey })
    }
  }, [pageState.filterKey, pageState.page, effectivePage, filterKey])

  const toggleGuildExpansion = useCallback((guildCode: string) => {
    setExpandedGuild((prev) => (prev === guildCode ? null : guildCode))
  }, [])

  return {
    selectedCluster,
    setSelectedCluster,
    sortBy,
    handleSortChange,
    expandedGuild,
    toggleGuildExpansion,
    searchQuery,
    setSearchQuery,
    currentPage: effectivePage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    clusters,
    filteredGuilds,
    sortedGuilds,
    totalPages,
    startIndex,
    endIndex,
    paginatedGuilds
  }
}
