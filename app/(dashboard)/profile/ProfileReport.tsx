'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { Button, Skeleton } from '@tacticus/ui-kit'

type Result<T> =
  { kind: 'pending' } | { kind: 'failed' } | { kind: 'ready'; data: T }

export function ProfileReport<T>({
  path,
  label,
  children
}: {
  path: string
  label: string
  children: (data: T) => ReactNode
}) {
  const [result, show] = useState<Result<T>>({ kind: 'pending' })
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    async function read() {
      try {
        const response = await fetch(path, { signal: request.signal })
        if (!response.ok) throw new Error('Report unavailable')
        const data: T = await response.json()
        if (!data) throw new Error('No response')
        if (!request.signal.aborted) show({ kind: 'ready', data })
      } catch {
        if (!request.signal.aborted) show({ kind: 'failed' })
      }
    }
    void read()
    return () => request.abort()
  }, [attempt, path])
  if (result.kind === 'pending')
    return (
      <div role="status" aria-label={'Loading ' + label}>
        <Skeleton className="h-20 w-full rounded-lg" />
      </div>
    )
  if (result.kind === 'failed')
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-sm">
          Could not load {label}.
        </p>
        <Button
          type="button"
          className="min-h-11 text-sm"
          variant="outline"
          onClick={() => {
            show({ kind: 'pending' })
            retry((i) => i + 1)
          }}
        >
          Try again
        </Button>
      </div>
    )
  return children(result.data)
}
