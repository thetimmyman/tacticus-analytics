'use client'

import { useId, useState } from 'react'
import Image from 'next/image'
import { ArrowDown, LandPlot } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { zoneDisplayName, zoneShortName } from '@/app/lib/war/war-naming'
import { formatNumber } from '@/app/lib/utils/number-format'
import {
  type GuildWarSeason,
  type GuildWarZoneType,
  zoneIconUrl,
  zoneEffect
} from '../_data/guild-war-map'

type Place = {
  id: string
  row: number
  column: number
  config?: GuildWarZoneType
}

function Terrain({
  config,
  large = false
}: {
  config?: GuildWarZoneType
  large?: boolean
}) {
  const url = zoneIconUrl(config?.visualId)
  const [failed, reject] = useState(false)
  const size = large ? 'mx-auto h-40 w-full max-w-56' : 'size-11 sm:size-14'
  return url && !failed ? (
    <Image
      alt=""
      src={url}
      onError={() => reject(true)}
      width={224}
      height={224}
      className={
        size +
        ' object-contain motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5'
      }
    />
  ) : (
    <LandPlot className={size + ' text-secondary-wh40k'} aria-hidden="true" />
  )
}
function points(config?: GuildWarZoneType) {
  return config?.score == null
    ? 'Unscored'
    : formatNumber(config.score) + ' pts'
}
function ZoneDetail({ place, close }: { place: Place; close: () => void }) {
  const title = useId()
  const { id, row, column, config } = place
  const fields = [
    ['Base score', points(config)],
    [
      'Position',
      config?.canBeMoved == null
        ? 'Unknown'
        : config.canBeMoved
          ? 'Movable'
          : 'Fixed'
    ],
    ['Effect', config ? zoneEffect(config.buffId) : 'Unknown']
  ]
  return (
    <ModalShell
      titleId={title}
      onClose={close}
      closeLabel="Close location"
      size="sm"
    >
      <div>
        <h2 id={title} className="text-lg font-bold wrap-anywhere">
          {zoneDisplayName(id)}
        </h2>
        <p className="text-sm text-secondary-wh40k">
          Row {row + 1} · Column {column + 1}
        </p>
      </div>
      <div className="rounded-xl border border-(--card-border) bg-radial from-[color-mix(in_srgb,var(--accent)_16%,transparent)] to-transparent">
        <Terrain config={config} large />
      </div>
      <dl className="divide-y divide-(--card-border) text-sm">
        {fields.map(([name, value]) => (
          <div
            className="flex flex-wrap items-baseline justify-between gap-x-3 py-2"
            key={name}
          >
            <dt className="text-secondary-wh40k">{name}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </ModalShell>
  )
}

export function ZoneLayout({
  season,
  layoutId,
  poolId
}: {
  season: GuildWarSeason
  layoutId: string
  poolId: string
}) {
  const [place, inspect] = useState<Place | null>(null)
  const zones = season.zoneGrid.flatMap((line, row) =>
    line.map((id, column) => ({
      id,
      row,
      column,
      config: season.zoneTypes[id]
    }))
  )
  return (
    <Panel
      title="Zone layout"
      headingLevel={2}
      id={layoutId}
      tabIndex={-1}
      className="scroll-mt-16 [&>div:first-child>div:first-child]:flex [&>div:first-child>div:first-child]:min-h-11 [&>div:first-child>div:first-child]:flex-col [&>div:first-child>div:first-child]:justify-center [&>div:first-child>div:first-child]:basis-auto [&>div:first-child>div:last-child]:basis-auto [&>div:first-child]:items-center [&>div:first-child]:justify-between"
      meta={zones.length + ' zones · Base points'}
      actions={
        <a
          href={'#' + poolId}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4 md:hidden"
        >
          Boards
          <ArrowDown aria-hidden="true" className="size-4" />
        </a>
      }
    >
      <ol className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {zones.map((zone) => {
          const { id, row, column, config } = zone
          const name = zoneDisplayName(id)
          const short = zoneShortName(id)
          return (
            <li key={row + '-' + column}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => inspect(zone)}
                className="group relative flex h-full w-full flex-col items-center justify-between rounded-lg border border-(--card-border) bg-linear-to-b from-[color-mix(in_srgb,var(--accent)_8%,transparent)] to-transparent px-0.5 pb-1.5 text-center text-xs hover:border-(--accent) hover:bg-(--hover-bg) sm:px-1 sm:pb-2"
              >
                <Terrain key={id} config={config} />
                <span className="my-auto text-balance font-semibold leading-tight wrap-anywhere sm:text-sm">
                  <span className="min-[375px]:hidden">
                    {short}
                    {short !== name && (
                      <span className="sr-only"> · {name}</span>
                    )}
                  </span>
                  <span className="hidden min-[375px]:inline">{name}</span>
                </span>
                <span className="mt-0.5 text-xs text-secondary-wh40k tabular-nums">
                  {points(config)}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {place && <ZoneDetail place={place} close={() => inspect(null)} />}
    </Panel>
  )
}
