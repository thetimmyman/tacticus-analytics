'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import type { MyAttacksPage } from '@/app/lib/war/my-attacks'

const PAGE_SIZE = 20

export const MY_ATTACKS_QUERY_KEY = ['wars', 'my-attacks'] as const

async function fetchMyAttacks(offset: number): Promise<MyAttacksPage> {
  const response = await fetch(
    `/api/wars/my-attacks?offset=${offset}&limit=${PAGE_SIZE}`
  )
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as MyAttacksPage
}

export function useMyAttacks() {
  return useInfiniteQuery({
    queryKey: MY_ATTACKS_QUERY_KEY,
    queryFn: ({ pageParam }) => fetchMyAttacks(pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.hasMore
        ? allPages.reduce((count, page) => count + page.attacks.length, 0)
        : undefined,
    staleTime: 60 * 1000
  })
}
