'use client'

import { useEffect, useState } from 'react'
import { useStatusReading } from './useStatusReading'
import {
  SYNC_FEEDS,
  readFeed,
  type SyncFeedReading,
  type SyncFeedStatus
} from '@/app/lib/sync/feed-freshness'

export function worstStatus(
  readings: SyncFeedReading[]
): SyncFeedStatus | null {
  if (readings.length === 0) return null
  const rank: Record<SyncFeedStatus, number> = {
    current: 0,
    late: 1,
    overdue: 2,
    never: 2
  }
  return readings.reduce(
    (worst, r) => (rank[r.status] > rank[worst] ? r.status : worst),
    'current' as SyncFeedStatus
  )
}

function readSnapshot(payload: unknown, scope: string) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    !('feeds' in payload) ||
    !Array.isArray(payload.feeds)
  )
    return null
  if (
    scope &&
    (!('guildCode' in payload) ||
      typeof payload.guildCode !== 'string' ||
      payload.guildCode.trim().toUpperCase() !== scope)
  )
    return null
  const now = Date.now()
  const feeds = []
  for (const definition of SYNC_FEEDS) {
    const value = payload.feeds.find((item) => item?.key === definition.key)
    if (
      !value ||
      !(
        value.ageSeconds === null ||
        (typeof value.ageSeconds === 'number' &&
          Number.isFinite(value.ageSeconds) &&
          value.ageSeconds >= 0)
      )
    )
      return null
    feeds.push({
      definition,
      lastWrite:
        value.ageSeconds === null ? null : now - value.ageSeconds * 1000,
      cadence:
        typeof value.cadenceSeconds === 'number'
          ? value.cadenceSeconds
          : undefined
    })
  }
  return { now, feeds }
}

export function useSyncFeedFreshness(enabled = true, guildCode = '') {
  const { value, ...check } = useStatusReading(
    '/api/sync/freshness',
    enabled ? guildCode.trim().toUpperCase() : null,
    readSnapshot
  )
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!value) return
    const update = () => setTick(Date.now())
    const id = window.setInterval(update, 15_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [value])
  const readings =
    value?.feeds.map(({ definition, lastWrite, cadence }) =>
      readFeed(definition, lastWrite, Math.max(tick, value.now), cadence)
    ) ?? []
  return { readings, loaded: value !== null, ...check }
}
