'use client'

import type { ReactNode } from 'react'
import { Skeleton } from '@tacticus/ui-kit'
import { useWarInfo } from '../_hooks'
import WarHeader from './WarHeader'
import { WarReadNotice } from './WarReadNotice'

export default function WarLayoutClient({
  warId,
  children
}: {
  warId: string
  children: ReactNode
}) {
  const { data, isLoading, isFetching, isError, refetch } = useWarInfo(warId)
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      {isLoading && (
        <div role="status">
          <span className="sr-only">Loading match…</span>
          <Skeleton className="h-36 rounded-xl" />
        </div>
      )}
      {(isError || (!isLoading && !data)) && (
        <WarReadNotice
          area="match"
          stale={!!data}
          busy={isFetching}
          retry={() => void refetch()}
        />
      )}
      {data && <WarHeader war={data} />}
      {children}
    </div>
  )
}
