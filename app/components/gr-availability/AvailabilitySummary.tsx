'use client'

import { StatusMessageIcon } from '@/app/components/gr-availability/StatusMessageIcon'
import type {
  ExportStatusType,
  PlayerAvailability,
  StatusState,
  SyncStatusType
} from '@/app/components/gr-availability/types'

interface AvailabilitySummaryProps {
  exportStatus: StatusState<ExportStatusType>
  syncStatus: StatusState<SyncStatusType>
  players: PlayerAvailability[]
  totalTokensAvailable: number
  totalBombsAvailable: number
  cappedPlayers: number
  playersWithApiKeys: Set<string>
}

export const AvailabilitySummary = ({
  exportStatus,
  syncStatus,
  players,
  totalTokensAvailable,
  totalBombsAvailable,
  cappedPlayers,
  playersWithApiKeys
}: AvailabilitySummaryProps) => {
  const facts = [
    ['Players', players.length],
    ['Ready', totalTokensAvailable],
    ['At cap', cappedPlayers],
    ['Bombs', totalBombsAvailable],
    ['Linked', playersWithApiKeys.size]
  ] as const
  return (
    <>
      {!!players.length && (
        <dl className="grid grid-cols-5 divide-x divide-(--card-border) rounded-lg border border-(--card-border) py-2 text-center tabular-nums">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-secondary-wh40k">{label}</dt>
              <dd className="text-base font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {Object.entries({ syncStatus, exportStatus }).map(
        ([key, { type, message }]) =>
          type &&
          message && (
            <div
              role={type === 'error' ? 'alert' : 'status'}
              key={key}
              className="flex items-start gap-2 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) p-2 text-sm wrap-anywhere"
            >
              <StatusMessageIcon
                type={type}
                className="mt-0.5 size-4 shrink-0"
              />
              {message}
            </div>
          )
      )}
    </>
  )
}
