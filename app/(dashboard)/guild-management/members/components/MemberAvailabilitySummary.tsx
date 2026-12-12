'use client'

import type { TokenUsageData, ExtendedMember } from './types'
import { getTokenUsageSummary, getBombStatus } from './utils'

interface MemberAvailabilitySummaryProps {
  members: ExtendedMember[]
  tokenData: Record<string, TokenUsageData>
  selectedSeason: string
  tokenDataError?: string | null
  tokenDataLoading?: boolean
  onRetryTokenData?: () => void
}

export function MemberAvailabilitySummary({
  members,
  tokenData,
  selectedSeason,
  tokenDataError,
  tokenDataLoading,
  onRetryTokenData
}: MemberAvailabilitySummaryProps) {
  if (!selectedSeason || !members.length) return null
  const tokens = members.flatMap(
    (m) => getTokenUsageSummary(m, tokenData)?.available ?? []
  )
  const bombs = members.flatMap(
    (m) => getBombStatus(m, tokenData)?.available ?? []
  )
  const known = tokens.length || bombs.length
  const coverage = (n: number) =>
    n === members.length
      ? 'All members'
      : n + ' of ' + members.length + ' reporting'
  return (
    <section
      aria-label="Guild availability"
      className="rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) py-2 text-sm"
    >
      {tokenDataError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-x-2"
        >
          <span>
            Token availability is temporarily unavailable.
            {!!known && ' Showing the last report.'}
          </span>
          {onRetryTokenData && (
            <button
              type="button"
              className="min-h-11 px-2 font-semibold underline"
              onClick={onRetryTokenData}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {tokenDataLoading ? (
        <p role="status">Checking guild availability…</p>
      ) : known ? (
        <div className="grid grid-cols-2 divide-x divide-(--card-border)">
          {[
            {
              label: 'Tokens ready',
              icon: '/images/tokens/ui_icon_resource_token_battle_guildboss.png',
              value: tokens.reduce((a, b) => a + b, 0),
              count: tokens.length
            },
            {
              label: 'Bombs ready',
              icon: '/images/tokens/ui_icon_bomb.png',
              value: bombs.filter(Boolean).length,
              count: bombs.length
            }
          ].map(({ label, icon, value, count }) => (
            <div
              key={label}
              className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-center sm:gap-x-3"
            >
              <span className="inline-flex items-center gap-1 font-semibold max-[379px]:text-xs">
                <img
                  className="size-6 object-contain max-[359px]:size-5 sm:size-7"
                  alt=""
                  width={28}
                  height={28}
                  src={icon}
                />
                {label}
              </span>
              <strong className="text-lg leading-6 sm:text-xl tabular-nums">
                {count ? value : '—'}
              </strong>
              <span className="text-xs text-secondary-wh40k">
                {count ? coverage(count) : 'No reports'}
              </span>
            </div>
          ))}
        </div>
      ) : tokenDataError ? null : (
        <p>No members have reported availability.</p>
      )}
    </section>
  )
}
