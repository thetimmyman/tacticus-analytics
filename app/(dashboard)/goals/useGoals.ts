'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Goal } from '@/app/lib/goals/model'
import {
  getBrowserStorage,
  goalsStorageKey,
  loadGoals,
  saveGoals,
  type LoadResult
} from '@/app/lib/goals/storage'

export type SaveProblem = 'unavailable' | 'full' | null

export interface GoalsState {
  /** False until the browser's saved goals have been read. */
  loaded: boolean
  goals: Goal[]
  load: Pick<LoadResult, 'status' | 'dropped'>
  saveProblem: SaveProblem
  /** Replaces the list and writes it to this browser. */
  commit: (next: Goal[]) => void
}

/**
 * Goals for one signed-in account, kept in this browser only. Reads after
 * mount (the server cannot see browser storage), writes on every change and
 * follows changes made in another tab.
 */
export function useGoals(userId: string): GoalsState {
  const [goals, setGoals] = useState<Goal[]>([])
  const [loaded, setLoaded] = useState(false)
  const [load, setLoad] = useState<GoalsState['load']>({
    status: 'empty',
    dropped: 0
  })
  const [saveProblem, setSaveProblem] = useState<SaveProblem>(null)
  const storageUnavailable = useRef(false)

  useEffect(() => {
    const read = () => {
      const result = loadGoals(getBrowserStorage(), userId)
      storageUnavailable.current = result.status === 'unavailable'
      setGoals(result.goals)
      setLoad({ status: result.status, dropped: result.dropped })
      setLoaded(true)
    }
    read()
    const onStorage = (event: StorageEvent) => {
      if (event.key === goalsStorageKey(userId)) read()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [userId])

  const commit = useCallback(
    (next: Goal[]) => {
      setGoals(next)
      const result = saveGoals(getBrowserStorage(), userId, next)
      setSaveProblem(result.ok ? null : result.reason)
    },
    [userId]
  )

  return { loaded, goals, load, saveProblem, commit }
}
