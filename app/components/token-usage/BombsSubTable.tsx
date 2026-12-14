'use client'

/**
 * Bombs are a parallel consumable (flat damage, cap 1, own regen), never folded
 * into tokens. Renders nothing without an envelope or with the gate off.
 */

import { memo } from 'react'
import Image from 'next/image'
import { formatNumber } from '@tacticus/app-core/formatters'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'

interface BombsSubTableProps {
  forecast: SeasonForecastEnvelope | null
}

function BombsSubTable({ forecast }: BombsSubTableProps) {
  if (!forecast) return null
  const { bombs } = forecast

  const ended = forecast.season.seconds_remaining <= 0
  return (
    <section
      className="flex flex-wrap items-center gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
      data-testid="bombs-sub-table"
      aria-label="Bomb pool summary"
    >
      <div className="flex items-center gap-2">
        <Image
          src="/images/tokens/ui_icon_bomb.png"
          alt=""
          width={36}
          height={36}
          unoptimized
          className="size-9 object-contain"
        />
        <div>
          <h2 className="text-sm font-semibold">Bombs</h2>
          <p className="text-xs text-secondary-wh40k">Tracked separately</p>
        </div>
      </div>
      <dl className="grid min-w-0 flex-1 basis-60 grid-cols-3 gap-1 text-center tabular-nums">
        {[
          [ended ? 'At close' : 'Ready', bombs.available_now],
          ['Due to refill', bombs.yet_to_regen],
          ['By season end', bombs.capacity]
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-secondary-wh40k">{label}</dt>
            <dd className="text-lg font-semibold">
              {formatNumber(Number(value), 0)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
export default memo(BombsSubTable)
