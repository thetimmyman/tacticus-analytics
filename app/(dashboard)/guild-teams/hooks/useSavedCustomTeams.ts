'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  SavedTeam,
  SavedTeamHero
} from '@/app/lib/guild-teams/saved-teams'

const KEY = ['guild-teams-saved'] as const
const ENDPOINT = '/api/guild-teams/saved'

export interface SavedTeamPayload {
  name: string
  heroes: SavedTeamHero[]
}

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

async function fetchTeams(): Promise<SavedTeam[]> {
  const response = await fetch(ENDPOINT)
  if (!response.ok) throw await failure(response, 'Failed to load saved teams')
  const payload = (await response.json()) as { teams?: unknown }
  if (!Array.isArray(payload.teams)) {
    throw new Error('Your saved teams came back in an unexpected form')
  }
  return payload.teams as SavedTeam[]
}

async function send(
  method: 'POST' | 'PATCH' | 'DELETE',
  url: string,
  body: unknown,
  fallback: string
): Promise<void> {
  const response = await fetch(url, {
    method,
    headers:
      body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  if (!response.ok) throw await failure(response, fallback)
}

/** The signed-in member's own saved custom teams. */
export function useSavedCustomTeams() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY })

  const query = useQuery({
    queryKey: KEY,
    queryFn: fetchTeams,
    staleTime: 30_000,
    retry: 1
  })

  const save = useMutation({
    mutationFn: ({ id, ...payload }: SavedTeamPayload & { id?: string }) =>
      id
        ? send('PATCH', ENDPOINT, { id, ...payload }, 'Failed to save team')
        : send('POST', ENDPOINT, payload, 'Failed to save team'),
    onSuccess: refresh
  })

  const remove = useMutation({
    mutationFn: (id: string) =>
      send(
        'DELETE',
        `${ENDPOINT}?id=${encodeURIComponent(id)}`,
        undefined,
        'Failed to delete team'
      ),
    onSuccess: refresh
  })

  return { ...query, teams: query.data ?? [], save, remove }
}
