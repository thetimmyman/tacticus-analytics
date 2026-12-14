'use client'
import Image from 'next/image'
import { UserRound } from 'lucide-react'
import { useState } from 'react'
import {
  getFrameUrl,
  getPortraitUrl
} from '@/app/(dashboard)/roster/utils/tile-art'
import {
  getRankIconUrl,
  getRarityFromProgressionIndex
} from '@/app/(dashboard)/roster/utils/roster-helpers'
import type { EnrichedRosterUnit } from './lineup-editor-model'

export function LineupPortrait({
  unit,
  details = false
}: {
  unit: Pick<
    EnrichedRosterUnit,
    'id' | 'name' | 'engineId' | 'rank' | 'progressionIndex'
  > & {
    heroMapping?: EnrichedRosterUnit['heroMapping']
    portraitUrl?: string
  }
  details?: boolean
}) {
  const [failed, fail] = useState<string[]>([])
  const art = getPortraitUrl(
    unit.heroMapping?.unit_id ?? unit.engineId ?? unit.id
  )
  const backup = unit.heroMapping?.web_icon_url ?? unit.portraitUrl
  const src = art && !failed.includes(art) ? art : backup
  const name = unit.name || unit.id
  const rank = details && unit.rank != null ? getRankIconUrl(unit.rank) : null
  const frame =
    unit.progressionIndex != null
      ? getFrameUrl(getRarityFromProgressionIndex(unit.progressionIndex))
      : null
  return (
    <span
      title={name}
      aria-hidden
      className="relative block aspect-[190/247] w-full overflow-hidden rounded-md bg-(--bg-secondary) ring-1 ring-inset ring-(--card-border)"
    >
      {src && !failed.includes(src) ? (
        <Image
          src={src}
          width={96}
          height={125}
          unoptimized
          alt=""
          className={
            art
              ? 'h-full w-full object-cover'
              : 'h-full w-full object-contain p-0.5'
          }
          onError={() => fail((old) => [...old, src])}
        />
      ) : (
        <span className="flex h-full items-center justify-center px-0.5 text-center text-xs font-semibold text-secondary-wh40k">
          {details ? (
            <UserRound className="size-7" aria-hidden />
          ) : (
            <span className="line-clamp-3 text-[11px] leading-3 wrap-anywhere">
              {name}
            </span>
          )}
        </span>
      )}
      {frame && (
        <Image
          width={96}
          height={125}
          unoptimized
          src={frame}
          alt=""
          className="pointer-events-none absolute inset-0 size-full"
        />
      )}
      {rank && (
        <Image
          src={rank}
          alt=""
          unoptimized
          width={32}
          height={32}
          className="absolute bottom-0.5 left-0.5 w-1/3 drop-shadow-md"
        />
      )}
    </span>
  )
}
