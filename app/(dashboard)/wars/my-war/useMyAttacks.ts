'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import {
  MY_ATTACKS_DEFAULT_LIMIT,
  MY_ATTACKS_MAX_OFFSET,
  type MyAttacksPage
} from '@/app/lib/war/my-attacks'

export const MY_ATTACKS_QUERY_KEY = ['wars', 'my-attacks'] as const

async function fetchMyAttacks(
  offset: number,
  signal: AbortSignal
): Promise<MyAttacksPage> {
  const response = await fetch(
    `/api/wars/my-attacks?offset=${offset}&limit=${MY_ATTACKS_DEFAULT_LIMIT}`,
    { signal }
  )
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as MyAttacksPage
}

export function useMyAttacks() {
  return useInfiniteQuery({
    queryKey: MY_ATTACKS_QUERY_KEY,
    queryFn: ({ pageParam, signal }) => fetchMyAttacks(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages, lastOffset) => {
      if (!lastPage.hasMore || !lastPage.attacks.length) return undefined
      // A live import can shift an attack onto the next page. Advance by
      // the raw page size, but stop if an entire page is repeated.
      const next = lastOffset + lastPage.attacks.length
      if (next > MY_ATTACKS_MAX_OFFSET) return undefined
      if (pages.length > 1) {
        const previous = new Set(
          pages
            .slice(0, -1)
            .flatMap((page) => page.attacks.map((attack) => attack.id))
        )
        if (lastPage.attacks.every((attack) => previous.has(attack.id)))
          return undefined
      }
      return next
    },
    staleTime: 60 * 1000
  })
}
