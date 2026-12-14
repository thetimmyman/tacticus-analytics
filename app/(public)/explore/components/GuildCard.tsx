'use client'

import { useEffect, useId, useRef } from 'react'
import { Check, ChevronDown, GitCompareArrows, Trophy } from 'lucide-react'
import { Chip } from '@tacticus/ui-kit'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { isGuildUuid } from '@/app/lib/format/guild'
import type { GuildData } from '../types'
import {
  displayDamage,
  guildTag,
  present,
  warRank,
  type SortBy
} from '../explore-model'
import { GuildHighlights, type HighlightFilters } from './GuildHighlights'

interface GuildCardProps extends HighlightFilters {
  guild: GuildData
  isExpanded: boolean
  onToggleExpand: (code: string) => void
  hasMounted: boolean
  sortBy?: SortBy
  maxDamage?: number
  selected?: boolean
  limitReached?: boolean
  onCompare?: (code: string) => void
}
const time = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
})
function rank(n: number | null) {
  return n ? '#' + present(n) : '—'
}
function Metric({
  label,
  value,
  bar
}: {
  label: string
  value: string
  bar?: number
}) {
  return (
    <div className="min-w-0 space-y-0.5 wrap-anywhere">
      <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
        {label}
      </dt>
      <dd className="font-mono text-sm font-bold text-primary-wh40k tabular-nums sm:text-base">
        {value}
        {bar != null && (
          <BarMeter
            ariaLabel="Damage relative to the highest matching guild"
            size="xs"
            className="mt-1"
            animate={false}
            value={bar}
          />
        )}
      </dd>
    </div>
  )
}

export function GuildCard({
  guild,
  isExpanded,
  onToggleExpand,
  hasMounted,
  sortBy = 'ranking',
  maxDamage = 0,
  selected = false,
  limitReached = false,
  onCompare,
  ...filters
}: GuildCardProps) {
  const detailsId = useId()
  const headerRef = useRef<HTMLDivElement>(null)
  const tag = guildTag(guild)
  const cluster =
    guild.cluster_name && !isGuildUuid(guild.cluster_name)
      ? guild.cluster_name
      : ''
  const byWar = sortBy === 'warRank'
  const leading = byWar ? warRank(guild) : guild.current_gr_ranking
  const podium = leading != null && leading > 0 && leading < 4
  const timestamp =
    hasMounted && guild.last_updated ? Date.parse(guild.last_updated) : NaN
  const average = sortBy === 'average'
  const damage = average ? guild.avg_damage_per_battle : guild.total_damage
  const veteran = sortBy === 'veterans'

  // Expanding one card collapses the previous one and may shift this header.
  useEffect(() => {
    if (isExpanded) headerRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [isExpanded])
  return (
    <article
      className={
        'min-w-0 rounded-xl border bg-(--card-bg) text-primary-wh40k ' +
        (isExpanded || selected
          ? 'border-(--accent)'
          : 'border-(--card-border)')
      }
    >
      <div className="relative flex min-w-0 gap-1.5 px-(--kit-pad) sm:gap-3">
        <div
          ref={headerRef}
          className="grid min-w-0 flex-1 scroll-mt-36 cursor-pointer grid-cols-[minmax(3.25rem,auto)_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-lg py-2 sm:gap-x-3 md:grid-cols-[5rem_minmax(0,1fr)_clamp(15rem,33vw,28rem)_auto] hover:bg-(--hover-bg) has-focus-visible:bg-(--hover-bg)"
          onClick={() => onToggleExpand(guild.guild_code)}
        >
          <div
            className={
              'flex min-h-14 flex-col items-center justify-center rounded-lg px-1 text-center tabular-nums ' +
              (podium
                ? 'bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_17%,transparent)] to-[color-mix(in_srgb,var(--accent)_4%,transparent)]'
                : 'bg-(--bg-secondary)')
            }
          >
            <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary-wh40k">
              {podium && <Trophy className="size-3.5" aria-hidden="true" />}
              {byWar ? 'War' : 'Raid'}
            </span>
            <strong
              className={
                podium ? 'text-xl text-(--accent)' : 'text-sm sm:text-base'
              }
            >
              {rank(leading)}
            </strong>
          </div>
          <div className="min-w-0">
            <h3 className="font-bold tracking-tight text-primary-wh40k sm:text-lg">
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? detailsId : undefined}
                className="flex min-h-11 min-w-11 max-w-full items-center rounded-md py-1 text-left wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:shadow-[0_0_0_2px_black]"
              >
                {guild.guild_name}
              </button>
            </h3>
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs wrap-anywhere text-secondary-wh40k">
              {tag && <span className="font-mono font-semibold">{tag}</span>}
              {tag && cluster && <span aria-hidden="true">·</span>}
              {cluster && <span>{cluster}</span>}
              {guild.is_premium && <Chip tone="accent">Premium</Chip>}
            </div>
          </div>
          <ChevronDown
            aria-hidden="true"
            className={
              'size-5 shrink-0 text-secondary-wh40k md:order-last ' +
              (isExpanded ? 'rotate-180' : '')
            }
          />
          <dl className="col-span-full grid grid-cols-[minmax(3rem,1fr)_minmax(3rem,1fr)_minmax(0,1.6fr)] items-start gap-2 pt-1 text-left md:col-auto md:pt-0">
            <Metric
              label={byWar ? 'Raid rank' : 'War rank'}
              value={rank(byWar ? guild.current_gr_ranking : warRank(guild))}
            />
            <Metric
              label={veteran ? 'Veterans' : 'Raiders'}
              value={present(
                veteran ? guild.veteran_count : guild.active_players
              )}
            />
            <Metric
              label={average ? 'Avg. damage' : 'Damage'}
              value={displayDamage(damage, guild.isObfuscated)}
              bar={
                maxDamage > 0 && damage != null
                  ? (100 * damage) / maxDamage
                  : undefined
              }
            />
          </dl>
        </div>
        {onCompare && (
          <button
            type="button"
            aria-label={'Compare ' + guild.guild_name}
            aria-pressed={selected}
            disabled={limitReached && !selected}
            onClick={() => onCompare(guild.guild_code)}
            title={
              limitReached && !selected
                ? 'Remove a selection to compare this guild'
                : 'Compare ' + guild.guild_name
            }
            className="my-3 inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-(--card-border) text-sm font-semibold hover:bg-(--hover-bg) disabled:opacity-45 aria-pressed:border-(--accent) aria-pressed:bg-(--hover-bg) max-sm:flex-col max-sm:gap-0.5 max-sm:text-xs sm:min-w-28 sm:px-3 md:self-center"
          >
            {selected ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <GitCompareArrows aria-hidden="true" className="size-4" />
            )}
            <span>Compare</span>
          </button>
        )}
      </div>
      {isExpanded && (
        <div
          id={detailsId}
          className="min-w-0 space-y-3 border-t border-(--card-border) bg-(--bg-secondary) p-(--kit-pad) rounded-b-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-secondary-wh40k">
            <span>
              {guild.season ? 'Season ' + guild.season : 'Season unavailable'}
              {guild.isObfuscated && ' · Approximate damage'}
            </span>
            <span>
              Snapshot{' '}
              {Number.isFinite(timestamp)
                ? time.format(timestamp)
                : 'date unavailable'}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Metric
              label="Active players"
              value={present(guild.active_players)}
            />
            <Metric
              label="Total battles"
              value={present(guild.total_battles)}
            />
            <Metric
              label="Total damage"
              value={
                guild.isObfuscated
                  ? displayDamage(guild.total_damage, true)
                  : present(guild.total_damage)
              }
            />
            <Metric
              label="Avg. per battle"
              value={
                guild.isObfuscated
                  ? displayDamage(guild.avg_damage_per_battle, true)
                  : present(guild.avg_damage_per_battle)
              }
            />
            <Metric
              label="5-season veterans"
              value={present(guild.veteran_count)}
            />
          </dl>
          <GuildHighlights guild={guild} {...filters} />
        </div>
      )}
    </article>
  )
}
