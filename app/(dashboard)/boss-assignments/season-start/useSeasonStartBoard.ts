'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SeasonStartBoard } from '@/app/lib/season-start/claims'

const ENDPOINT = '/api/guild-raid/season-start'
const key = (season: number | null) => ['season-start-board', season] as const

async function failure(response: Response, fallback: string): Promise<Error> {
  try {
    const payload = (await response.json()) as {
      error?: string | { message?: string }
      message?: string
    }
    if (typeof payload.error === 'string') return new Error(payload.error)
    if (payload.error?.message) return new Error(payload.error.message)
    if (payload.message) return new Error(payload.message)
  } catch {
    // The fallback is the useful message.
  }
  return new Error(fallback)
}

async function fetchBoard(season: number | null): Promise<SeasonStartBoard> {
  const query = season === null ? '' : `?season=${season}`
  const response = await fetch(`${ENDPOINT}${query}`)
  if (!response.ok) throw await failure(response, 'Failed to load the board')
  const payload = (await response.json()) as { board?: SeasonStartBoard }
  if (!payload.board || !Array.isArray(payload.board.slots)) {
    throw new Error('The board came back in an unexpected form')
  }
  return payload.board
}

export interface ClaimInput {
  tier: number
  set: number
  /** Officers only: claim for this member instead of yourself. */
  playerId?: string
}

/** The guild's season start board, with claim and release actions. */
export function useSeasonStartBoard(season: number | null = null) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: key(season),
    queryFn: () => fetchBoard(season),
    // Other members claim while this is open; a short poll keeps it honest.
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: 1
  })
  const boardSeason = query.data?.season ?? season
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['season-start-board'] })

  const claim = useMutation({
    mutationFn: async (input: ClaimInput) => {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, season: boardSeason })
      })
      if (!response.ok) throw await failure(response, 'Failed to claim')
    },
    // A lost race leaves the board stale, so always reload.
    onSettled: refresh
  })

  const release = useMutation({
    mutationFn: async (playerId?: string) => {
      const params = new URLSearchParams({ season: String(boardSeason) })
      if (playerId) params.set('playerId', playerId)
      const response = await fetch(`${ENDPOINT}?${params}`, {
        method: 'DELETE'
      })
      if (!response.ok) throw await failure(response, 'Failed to release')
    },
    onSettled: refresh
  })

  return { ...query, board: query.data, claim, release }
}
