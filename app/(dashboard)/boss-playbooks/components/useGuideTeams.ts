'use client'

import { useEffect, useMemo, useState } from 'react'
import type { LineupStanding } from '@/app/lib/meta/lineup-evidence'
import type { RaidTeam } from './min-requirements/requirements-shared'

export type GuideLineup = RaidTeam & {
  damage?: number | null
  low?: number | null
  high?: number | null
  players?: number | null
  runs?: number | null
  standing?: LineupStanding
  seasons?: string[]
}
type Group = { rarity_set: string; teams: GuideLineup[] }
type Catalog = {
  available_rarity_sets: string[]
  default_rarity_sets: string[]
  rarity_teams: Group[]
}

const rank = (key: string) =>
  (key.startsWith('M') ? 100 : 0) + (Number(key.slice(1)) || 0)
function sorted(values: string[]) {
  return [...new Set(values)].sort((a, b) => rank(b) - rank(a))
}

async function fetchGroups(
  bossId: string,
  requested: string,
  signal: AbortSignal
): Promise<Catalog> {
  const suffix = requested ? '?rarity_sets=' + requested : ''
  const response = await fetch('/api/playbooks/' + bossId + '/teams' + suffix, {
    signal
  })
  if (!response.ok) throw new Error('Teams unavailable')
  const data: Catalog = await response.json()
  if (
    !Array.isArray(data?.available_rarity_sets) ||
    !Array.isArray(data?.default_rarity_sets) ||
    !Array.isArray(data?.rarity_teams) ||
    data.rarity_teams.some(
      (group) =>
        typeof group?.rarity_set !== 'string' || !Array.isArray(group.teams)
    )
  ) {
    throw new Error('No team results')
  }
  return data
}

// State lives in the guide keyed by boss, including when the guide appears
// inside a performance report. Reuse loaded stages until this guide closes.
export function useGuideTeams(bossId: string) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [selection, setSelection] = useState<string[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const available = sorted([
    ...(catalog?.available_rarity_sets ?? []),
    ...(catalog?.default_rarity_sets ?? [])
  ])
  const defaults = sorted(catalog?.default_rarity_sets ?? [])
  const selected = selection ?? defaults
  const groups = catalog?.rarity_teams ?? []
  const missing = selected.filter(
    (stage) => !groups.some((group) => group.rarity_set === stage)
  )
  const request = !catalog ? '' : missing.length ? missing.join(',') : null
  const error = request !== null && failed === request
  const loading = request !== null && !error
  const lineups = useMemo(
    () =>
      catalog?.rarity_teams.flatMap((group) =>
        group.teams.map((team) => ({ ...team, rarity_set: group.rarity_set }))
      ) ?? [],
    [catalog]
  )
  useEffect(() => {
    if (request === null) return
    const controller = new AbortController()
    const { signal } = controller
    void fetchGroups(bossId, request, signal)
      .then((payload) => {
        if (signal.aborted) return
        const stages = request
          ? request.split(',')
          : payload.default_rarity_sets
        if (
          stages.some(
            (stage) =>
              !payload.rarity_teams.some((group) => group.rarity_set === stage)
          )
        )
          throw new Error('Incomplete team results')
        setCatalog((current) => {
          if (!current || !request) return payload
          const incoming = payload.rarity_teams.filter((group) =>
            stages.includes(group.rarity_set)
          )
          return {
            ...current,
            rarity_teams: [
              ...current.rarity_teams.filter(
                (group) => !stages.includes(group.rarity_set)
              ),
              ...incoming
            ]
          }
        })
      })
      .catch(() => {
        if (!signal.aborted) setFailed(request)
      })
    return () => controller.abort()
  }, [attempt, bossId, request])

  const toggle = (stage: string) => {
    const active = selected.includes(stage)
    if (active && selected.length === 1) return
    setFailed(null)
    setSelection(
      active
        ? selected.filter((s) => s !== stage)
        : sorted([...selected, stage])
    )
  }
  return {
    available,
    selected,
    groups: selected.flatMap((stage) =>
      groups.filter((group) => group.rarity_set === stage)
    ),
    lineups,
    loading,
    error,
    missing,
    isDefault: selected.join(',') === defaults.join(','),
    retry: () => {
      setFailed(null)
      setAttempt((n) => n + 1)
    },
    reset: () => {
      setSelection(null)
      setFailed(null)
    },
    toggle
  }
}
