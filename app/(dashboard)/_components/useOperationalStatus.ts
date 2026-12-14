'use client'

import type { StatusResponse } from '@/app/api/health/status/route'
import { useStatusReading } from '@/app/lib/hooks/useStatusReading'

function readServiceStatus(value: unknown): StatusResponse | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('state' in value) ||
    !('summary' in value)
  )
    return null
  const { state, summary } = value
  if (state !== 'green' && state !== 'yellow' && state !== 'red') return null
  if (typeof summary !== 'string' || !summary.trim()) return null
  return { state, summary }
}

export function useOperationalStatus(enabled: boolean) {
  return useStatusReading(
    '/api/health/status',
    enabled ? 'service' : null,
    readServiceStatus
  )
}
