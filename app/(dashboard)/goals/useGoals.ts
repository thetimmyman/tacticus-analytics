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

export type SaveProblem = 'unavailable' | 'full' | 'changed' | null

// Keep the current list available to a file read that finishes after a local
// edit. A failed save must also survive storage events from another tab.
export function useGoals(userId: string) {
  const [loaded, setLoaded] = useState(false)
  const [goals, setGoals] = useState<Goal[]>([])
  const [load, setLoad] = useState<Pick<LoadResult, 'status' | 'dropped'>>({
    status: 'empty',
    dropped: 0
  })
  const [saveProblem, setSaveProblem] = useState<SaveProblem>(null)
  const current = useRef<Goal[]>([])
  const saved = useRef<Goal[] | null>(null)
  const dirty = useRef(false)

  const latest = useCallback(() => current.current, [])

  const reload = useCallback(() => {
    const result = loadGoals(getBrowserStorage(), userId)
    current.current = result.goals
    saved.current = result.status === 'unavailable' ? null : result.goals
    dirty.current = false
    setGoals(result.goals)
    setLoad({ status: result.status, dropped: result.dropped })
    setSaveProblem(null)
    setLoaded(true)
  }, [userId])

  useEffect(() => {
    reload()
    const onStorage = (event: StorageEvent) => {
      if (event.key !== goalsStorageKey(userId) && event.key !== null) return
      if (dirty.current) {
        setSaveProblem('changed')
        return
      }
      reload()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [userId, reload])

  const commit = useCallback(
    (next: Goal[]) => {
      current.current = next
      setGoals(next)
      dirty.current = true
      const storage = getBrowserStorage()
      // A storage event may still be queued. Recheck before replacing a different
      // list, including on a retry after a quota failure.
      const before = loadGoals(storage, userId)
      if (before.status === 'unavailable') {
        setSaveProblem('unavailable')
        return false
      }
      const expected = saved.current ?? []
      if (JSON.stringify(before.goals) !== JSON.stringify(expected)) {
        setSaveProblem('changed')
        return false
      }
      const result = saveGoals(storage, userId, next)
      if (!result.ok) {
        setSaveProblem(result.reason)
        return false
      }
      saved.current = next
      dirty.current = false
      setLoad({ status: 'ok', dropped: 0 })
      setSaveProblem(null)
      return true
    },
    [userId]
  )

  return { loaded, goals, load, saveProblem, commit, latest, reload }
}
