'use client'

import { Skeleton } from '@tacticus/ui-kit'
import ZoneStatsGrid from '../../_components/ZoneStatsGrid'
import { WarReadNotice } from '../../_components/WarReadNotice'
import { useWarZones } from '../../_hooks'

export default function ZoneStatsSection({ warId }: { warId: string }) {
  const { data, error, isLoading, isFetching, refetch } = useWarZones(warId)
  return (
    <section
      id="war-zone-results"
      tabIndex={-1}
      aria-labelledby="zone-heading"
      className="min-w-0 space-y-(--kit-gap) rounded-lg text-primary-wh40k"
    >
      <h2 className="text-lg font-semibold" id="zone-heading">
        Zone results
      </h2>
      {error && (
        <WarReadNotice
          area="zones"
          stale={!!data}
          busy={isFetching}
          retry={() => void refetch()}
        />
      )}
      {isLoading && (
        <div role="status">
          <span className="sr-only">Loading zones…</span>
          <Skeleton className="h-40 rounded-xl" />
        </div>
      )}
      {data &&
        (data.length ? (
          <ZoneStatsGrid key={warId} zones={data} />
        ) : (
          <p className="text-sm text-secondary-wh40k">
            No zone activity has synced for this match.
          </p>
        ))}
    </section>
  )
}
