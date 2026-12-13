'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  PersonalTeam,
  PersonalTeamHero,
  PersonalTeamSide
} from '@/app/lib/war/personal-teams'

const KEY = ['war-room-personal'] as const
const ENDPOINT = '/api/guild-war/war-room/personal'

export type PersonalTeamPayload = (
  { id: string; side?: never } | { id?: never; side: PersonalTeamSide }
) & {
  name?: string
  priority?: number | null
  notes?: string | null
  heroes?: PersonalTeamHero[]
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

async function fetchTeams(): Promise<PersonalTeam[]> {
  const response = await fetch(ENDPOINT)
  if (!response.ok) throw await failure(response, 'Failed to load your teams')
  const payload = (await response.json()) as { teams?: unknown }
  if (!Array.isArray(payload.teams)) {
    throw new Error('Your teams came back in an unexpected form')
  }
  return payload.teams as PersonalTeam[]
}

async function send(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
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

/** The signed-in member's own war teams and defence line. */
export function usePersonalTeams() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY })

  const query = useQuery({
    queryKey: KEY,
    queryFn: fetchTeams,
    staleTime: 30_000,
    retry: 1
  })

  const save = useMutation({
    mutationFn: ({ id, ...payload }: PersonalTeamPayload) =>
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

  const setLine = useMutation({
    mutationFn: (teamIds: string[]) =>
      send(
        'PUT',
        `${ENDPOINT}/line`,
        { teamIds },
        'Failed to save your defence line'
      ),
    // Optimistic: show the new order at once and roll back if the save fails.
    onMutate: async (teamIds) => {
      await queryClient.cancelQueries({ queryKey: KEY })
      const previous = queryClient.getQueryData<PersonalTeam[]>(KEY)
      if (previous) {
        queryClient.setQueryData<PersonalTeam[]>(
          KEY,
          previous.map((team) => {
            const index = teamIds.indexOf(team.id)
            return { ...team, linePosition: index === -1 ? null : index + 1 }
          })
        )
      }
      return { previous }
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(KEY, context.previous)
    },
    onSettled: refresh
  })

  return { ...query, teams: query.data ?? [], save, remove, setLine }
}
