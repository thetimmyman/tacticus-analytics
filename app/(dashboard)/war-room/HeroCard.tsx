'use client'

import { useId, useState } from 'react'
import clsx from 'clsx'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogDescription,
  RadixDialogHeader,
  RadixDialogTitle,
  RadixDialogTrigger
} from '@tacticus/ui-kit/radix-dialog'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import type { HeroCatalog } from '@/app/lib/catalogs'
import type { RosterHero } from '@/app/lib/hooks/shared/types'
import {
  getRankIconUrl,
  getRankName,
  getRarityFromProgressionIndex
} from '@/app/(dashboard)/roster/utils/roster-helpers'
import {
  getFrameUrl,
  getPortraitUrl,
  TILE_ASPECT_RATIO
} from '@/app/(dashboard)/roster/utils/tile-art'
import { TileStars } from '@/app/(dashboard)/roster/components/TileStars'
import {
  getStarsFromProgressionIndex,
  resolveRosterStars
} from '@/app/lib/tacticus/stars'
import type { HeroRole } from './types'

const ROLE_LABEL: Record<HeroRole, string> = {
  core: 'core',
  flex: 'flex',
  mow: 'MoW'
}

interface HeroCardProps {
  compact?: boolean
  unitId: string
  role: HeroRole
  catalog: HeroCatalog | undefined
  usedCount?: number
  notReady?: boolean
  rosterHero?: RosterHero | null
  rosterStatus?: 'loading' | 'error' | 'ready'
  floorRankIndex?: number | null
}

export default function HeroCard({
  unitId,
  role,
  catalog,
  compact = false,
  usedCount = 0,
  notReady = false,
  rosterHero,
  rosterStatus = 'ready',
  floorRankIndex = null
}: HeroCardProps) {
  const [open, setOpen] = useState(false)
  const detailId = useId()
  const { hero, portraitUrl, displayName, fallbackBadge } = resolveHeroPortrait(
    unitId,
    catalog
  )
  const used = usedCount > 0
  const progressionIndex = rosterHero?.progressionIndex ?? 0
  const rarity = getRarityFromProgressionIndex(progressionIndex)
  const rankIcon =
    role !== 'mow' && rosterHero?.rank != null
      ? getRankIconUrl(rosterHero.rank)
      : null
  // Portraits key on canonical unit_id; roster rows may carry the native id as `id` or `engineId`.
  const artUrl =
    [rosterHero?.engineId, hero?.engineId, hero?.unitId, rosterHero?.id]
      .map((id) => (id ? getPortraitUrl(id) : null))
      .find(Boolean) ?? portraitUrl
  const abilityRows = rosterHero?.abilities ?? []
  const abilityText = abilityRows.length
    ? abilityRows
        .map(
          (ability, index) =>
            `${ability.id || `Ability ${index + 1}`} ${ability.level ?? '—'}`
        )
        .join(' · ')
    : [
        rosterHero?.active != null ? `Active ${rosterHero.active}` : null,
        rosterHero?.passive != null ? `Passive ${rosterHero.passive}` : null
      ]
        .filter(Boolean)
        .join(' · ')
  const ownershipText = rosterHero
    ? 'Owned'
    : rosterStatus === 'loading'
      ? 'Loading roster…'
      : rosterStatus === 'error'
        ? 'Roster unavailable; ownership unknown.'
        : 'Not owned'
  const rankText =
    role === 'mow'
      ? 'No hero gear rank'
      : rosterHero?.rank != null
        ? `Gear ${getRankName(rosterHero.rank)}`
        : rosterHero
          ? 'Gear rank unavailable'
          : null
  const floorText =
    role !== 'mow' && rosterHero?.rank != null && floorRankIndex != null
      ? `${rosterHero.rank >= floorRankIndex ? 'Meets' : 'Below'} battlefield floor (${getRankName(floorRankIndex)})`
      : null
  const stars = resolveRosterStars(rosterHero?.starLevel, progressionIndex)
  const starsProgressionIndex =
    rosterHero?.starLevel != null
      ? (Array.from({ length: 20 }, (_, index) => index).find(
          (index) => getStarsFromProgressionIndex(index) === stars
        ) ?? progressionIndex)
      : progressionIndex
  const levelText =
    rosterHero?.xpLevel != null ? `Level ${rosterHero.xpLevel}` : null

  return (
    <RadixDialog open={open} onOpenChange={setOpen}>
      <div
        className={clsx(
          'flex min-w-0 flex-col items-center gap-1',
          compact ? 'w-full max-w-20' : 'w-[84px] shrink-0'
        )}
      >
        <RadixDialogTrigger asChild>
          <button
            type="button"
            aria-label={`${displayName || unitId} details`}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-describedby={detailId}
            title={`${displayName || unitId} · ${ROLE_LABEL[role]}${used ? ' · used this war' : ''}${notReady ? ' · not ready' : ''}`}
            className="group block min-h-11 min-w-11 w-full rounded-lg text-left hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
          >
            <div className="pt-[7%]">
              <div
                className={clsx(
                  'relative w-full motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:scale-[1.02]',
                  used ? 'opacity-75 grayscale' : '',
                  notReady && !used && 'rounded-md ring-2 ring-(--error-border)'
                )}
                style={{ aspectRatio: TILE_ASPECT_RATIO }}
              >
                <div
                  className="absolute overflow-hidden bg-(--bg-secondary)"
                  style={{ inset: '3.2% 3.7%' }}
                >
                  {artUrl ? (
                    <img
                      src={artUrl}
                      alt={displayName || unitId}
                      loading="lazy"
                      className={`h-full w-full ${artUrl === portraitUrl ? 'object-contain p-[12%]' : 'object-cover object-top'}`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-base font-semibold text-secondary-wh40k">
                      {fallbackBadge}
                    </div>
                  )}
                </div>
                <img
                  src={getFrameUrl(rarity)}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full select-none"
                  loading="lazy"
                />
                {rankIcon && (
                  <img
                    src={rankIcon}
                    alt=""
                    className="pointer-events-none absolute bottom-[1%] left-[1%] w-[30%] object-contain drop-shadow-sm"
                    loading="lazy"
                  />
                )}
                {!compact && rosterHero?.xpLevel != null && (
                  <span
                    aria-hidden
                    className="absolute bottom-[3%] right-[4%] rounded-sm bg-black/75 px-1 text-[11px] font-semibold leading-4 text-white"
                  >
                    {rosterHero.xpLevel}
                  </span>
                )}
                {rosterHero && (
                  <TileStars
                    progressionIndex={starsProgressionIndex}
                    className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2"
                  />
                )}
                {used && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-[4%] top-1/2 h-0.5 -translate-y-1/2 -rotate-12 rounded-sm bg-(--text-primary)"
                  />
                )}
                {used && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-amber-400 ring-1 ring-white dark:ring-zinc-900"
                  />
                )}
              </div>
            </div>
            <span
              title={displayName || unitId}
              className={clsx(
                'mt-1 block text-center font-medium leading-tight text-primary-wh40k',
                compact
                  ? 'truncate text-[11px] xl:text-xs'
                  : 'text-xs wrap-anywhere'
              )}
            >
              {displayName || unitId}
            </span>
          </button>
        </RadixDialogTrigger>
        <span id={detailId} className="sr-only">
          {ROLE_LABEL[role]} · {ownershipText}
          {used ? ' · used this war' : ''}
          {notReady ? ' · not ready' : ''}
        </span>
        <span
          className={clsx(
            'mt-auto rounded-md border px-1 text-center text-[11px] font-semibold leading-4 text-primary-wh40k',
            used
              ? 'border-(--warning-border) bg-(--warning-bg)'
              : notReady
                ? 'border-(--error-border) bg-(--error-bg)'
                : 'border-(--card-border) bg-(--bg-secondary)'
          )}
        >
          {ROLE_LABEL[role]}
        </span>
        {(used || notReady) && (
          <span className="text-[11px] font-semibold text-secondary-wh40k">
            {used ? 'Used' : 'Gap'}
          </span>
        )}
      </div>
      <RadixDialogContent className="max-w-sm">
        <RadixDialogHeader>
          <RadixDialogTitle>{displayName || unitId}</RadixDialogTitle>
          <RadixDialogDescription>
            {ROLE_LABEL[role]} · {ownershipText}
          </RadixDialogDescription>
        </RadixDialogHeader>
        <div className="flex min-w-0 items-start gap-3">
          {artUrl && (
            <div
              className="relative w-20 shrink-0 overflow-hidden rounded-lg bg-(--bg-secondary)"
              style={{ aspectRatio: TILE_ASPECT_RATIO }}
            >
              <img alt="" src={artUrl} className="size-full object-cover" />
              {rosterHero && (
                <img
                  alt=""
                  src={getFrameUrl(rarity)}
                  className="absolute inset-0 size-full"
                />
              )}
            </div>
          )}
          <div className="min-w-0 space-y-1 text-sm wrap-anywhere text-secondary-wh40k">
            {rankText && <div>{rankText}</div>}
            {levelText && <div>{levelText}</div>}
            {rosterHero && (
              <div>
                {rarity} · {stars} stars
              </div>
            )}
            {floorText && <div>{floorText}</div>}
            {abilityText && <div>Abilities: {abilityText}</div>}
            {role === 'mow' && (
              <div>Gear floor does not apply to Machines of War.</div>
            )}
            {used && (
              <div>
                {usedCount === 1
                  ? 'Used this war once'
                  : `Used this war ${usedCount} times`}
              </div>
            )}
            {notReady && (
              <div className="font-semibold text-primary-wh40k">
                Not ready for this battlefield floor.
              </div>
            )}
          </div>
        </div>
      </RadixDialogContent>
    </RadixDialog>
  )
}
