'use client'

import { Bomb, Swords, Skull, ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import {
  MechanicusEmptyState as EmptyState,
  TableSkeleton
} from '@tacticus/ui-kit'
import { formatDamage } from '@tacticus/app-core/formatters'
import { extractBadge } from '@/app/lib/catalogs/hero-portrait-resolver'
import MultipleCategoryBadges from '@/app/components/MultipleCategoryBadges'
import {
  formatDamagePercentage,
  getDamagePercentageColor
} from '@/app/lib/utils/damage-comparison'
import { getBattleLogPerformancePcts } from '@/app/lib/utils/battle-log-performance'
import {
  formatBattleLogTime,
  isKillingBlow,
  parseHeroDetails,
  parseMachineOfWarDetails,
  type BattleLogEntry,
  type HeroMapping
} from '@/app/lib/utils/battle-log-helpers'

interface BattleLogFilterOption<T extends string> {
  value: T
  label: string
  activeClassName: string
}

interface BattleLogControlsProps<T extends string> {
  options: readonly BattleLogFilterOption<T>[]
  value: T
  onChange: (value: T) => void
  pageSize: number
  onPageSizeChange: (value: number) => void
  pageSizes: readonly number[]
  filters?: ReactNode
}

export function BattleLogControls<T extends string>({
  options,
  value,
  onChange,
  pageSize,
  onPageSizeChange,
  pageSizes,
  filters
}: BattleLogControlsProps<T>) {
  return (
    <div
      className={
        filters
          ? '@container/filters grid min-w-0 gap-2'
          : 'flex flex-wrap items-center justify-between gap-2'
      }
    >
      <div
        role="group"
        aria-label="Battle type"
        className={
          filters
            ? 'grid grid-cols-5 gap-0.5 rounded-lg border border-(--card-border) bg-(--surface-well) p-0.5 @xl/filters:flex'
            : 'inline-flex flex-wrap gap-0.5 rounded-lg border border-(--card-border) bg-(--surface-well) p-0.5'
        }
      >
        {options.map((option) => {
          const active = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              disabled={options.length === 1}
              onClick={() => onChange(option.value)}
              className={`min-h-11 min-w-11 rounded-md border ${filters ? 'grow px-0.5 text-xs @xl/filters:px-3 @xl/filters:text-sm' : 'px-3 text-sm'} py-1 transition-colors ${active ? `${option.activeClassName} font-bold` : 'border-transparent text-secondary-wh40k hover:text-primary-wh40k hover:inset-ring-1'}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      <div
        className={
          filters
            ? 'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:flex-wrap'
            : 'contents'
        }
      >
        {filters}
        <label className="flex min-w-0 items-center justify-between gap-2">
          <span className="whitespace-nowrap text-xs text-secondary-wh40k">
            Per page:
          </span>
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="min-h-11 min-w-20 cursor-pointer rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm text-primary-wh40k"
          >
            {pageSizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}

interface PaginationProps {
  page: number
  setPage: (p: number) => void
  pageSize: number
  totalCount: number
  loading: boolean
}

export function BattleLogPagination({
  page,
  setPage,
  pageSize,
  totalCount,
  loading
}: PaginationProps) {
  if (totalCount <= 0) return null
  const totalPages = Math.ceil(totalCount / pageSize)

  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-1 border-b border-(--card-border) pb-2">
      <div
        role="status"
        className="text-xs tabular-nums text-secondary-wh40k shrink-0"
      >
        {Math.min(page * pageSize + 1, totalCount)}-
        {Math.min((page + 1) * pageSize, totalCount)} of {totalCount}
      </div>
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous battles"
            onClick={() => {
              if (page > 0 && !loading) setPage(page - 1)
            }}
            aria-disabled={page === 0 || loading}
            className="grid size-11 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k hover:bg-(--hover-bg) aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
          >
            <ChevronLeft size={17} aria-hidden />
          </button>
          <span className="text-xs text-primary-wh40k px-2">
            {page + 1}/{totalPages}
          </span>
          <button
            type="button"
            aria-label="Next battles"
            onClick={() => {
              if (page < totalPages - 1 && !loading) setPage(page + 1)
            }}
            aria-disabled={page >= totalPages - 1 || loading}
            className="grid size-11 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k hover:bg-(--hover-bg) aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
          >
            <ChevronRight size={17} aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}

interface HeroTeamIconsProps {
  heroes: string[]
  machine: string | null
  heroMappings: Map<string, HeroMapping>
  size?: 'sm' | 'lg'
}

export function HeroTeamIcons({
  heroes,
  machine,
  heroMappings,
  size = 'sm'
}: HeroTeamIconsProps) {
  const renderIcon = (unitId: string) => {
    const mapping = heroMappings.get(unitId)
    const label = mapping?.display_name || unitId
    const pixels = size === 'lg' ? 36 : 28
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        className={
          'relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-(--card-border) bg-(--hover-bg) text-xs font-semibold text-secondary-wh40k ' +
          (size === 'lg'
            ? 'size-9 max-[365px]:size-8'
            : 'size-6 @min-[68rem]/entry:size-7')
        }
      >
        <span aria-hidden>{extractBadge(label)}</span>
        {mapping?.web_icon_url && (
          <img
            key={mapping.web_icon_url}
            src={mapping.web_icon_url}
            width={pixels}
            height={pixels}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full rounded-full bg-(--card-bg) object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
          />
        )}
      </span>
    )
  }
  return (
    <>
      {heroes.map((heroId, i) => (
        <span key={heroId + '-' + i} className="shrink-0">
          {renderIcon(heroId)}
        </span>
      ))}
      {machine && <span className="shrink-0">{renderIcon(machine)}</span>}
    </>
  )
}

const integer = new Intl.NumberFormat('en-US')
function RemainingHealth({ entry }: { entry: BattleLogEntry }) {
  const { remainingHp: hp, maxHp: max } = entry
  return (
    <span className="inline-flex min-w-16 flex-col gap-1 text-xs text-secondary-wh40k tabular-nums">
      <span>
        HP{' '}
        <span
          data-remaining-hp=""
          className="font-medium text-(--danger)"
          title={hp != null ? integer.format(hp) + ' HP remaining' : undefined}
        >
          {hp == null ? '—' : formatDamage(hp)}
        </span>
      </span>
      {max != null && max > 0 && hp != null && (
        <span
          aria-hidden
          className="h-1 overflow-hidden rounded-full bg-(--card-border)"
        >
          <span
            data-health-bar=""
            className="block h-full rounded-full bg-(--danger)"
            style={{
              width: Math.max(0, Math.min(100, (100 * hp) / max)) + '%'
            }}
          />
        </span>
      )}
    </span>
  )
}

function Comparison({
  label,
  value
}: {
  label: 'Guild' | 'Cluster'
  value: number | null
}) {
  return (
    <span
      className="inline-flex min-w-0 flex-wrap items-center justify-end gap-x-1 text-xs leading-snug tabular-nums text-secondary-wh40k @min-[63rem]/entry:flex-col @min-[63rem]/entry:items-end"
      title={'vs ' + label + ' (player stats)'}
    >
      {value != null && (
        <span className="sr-only">Player season average versus </span>
      )}
      {label}
      <span className={'wrap-anywhere ' + getDamagePercentageColor(value)}>
        {formatDamagePercentage(value)}
      </span>
    </span>
  )
}

interface BattleLogEntryRowProps {
  entry: BattleLogEntry
  heroMappings: Map<string, HeroMapping>
  guildPerformancePctMap: ReadonlyMap<string, number | null>
  clusterPerformancePctMap: ReadonlyMap<string, number | null>
  clusterCode: string | null
  hasMounted: boolean
  desktopPrimary: ReactNode
  desktopSecondary: ReactNode
  mobileIdentity: ReactNode
  desktopGridClassName?: string
}

export function BattleLogEntryRow({
  entry,
  heroMappings,
  guildPerformancePctMap,
  clusterPerformancePctMap,
  clusterCode,
  hasMounted,
  desktopPrimary,
  desktopSecondary,
  mobileIdentity,
  desktopGridClassName = 'grid-cols-[36px_minmax(7rem,1.2fr)_minmax(9rem,1.5fr)_6rem_minmax(8.125rem,1.4fr)_5.5rem_4rem_4rem_5.5rem_6.5rem]'
}: BattleLogEntryRowProps) {
  const heroes = parseHeroDetails(entry.heroDetails)
  const machine = parseMachineOfWarDetails(entry.machineOfWarDetails)
  const hasUnits =
    entry.damageType !== 'Bomb' && (heroes.length > 0 || machine != null)
  const { guildPct, clusterPct } = getBattleLogPerformancePcts(
    entry,
    guildPerformancePctMap,
    clusterPerformancePctMap
  )
  const bomb = entry.damageType === 'Bomb'
  const Kind = bomb ? Bomb : Swords
  const damageClassName = bomb ? 'text-(--danger)' : 'text-(--accent)'
  const damage =
    entry.damageDealt == null ? '—' : formatDamage(entry.damageDealt)
  const detail =
    entry.damageDealt != null
      ? integer.format(entry.damageDealt) + ' damage'
      : undefined
  const finish = isKillingBlow(entry) ? (
    <Skull
      role="img"
      aria-label="Killing blow"
      className="ml-1 inline-block size-4 text-(--warning-text)"
    />
  ) : null
  const clock = formatBattleLogTime(entry.completedOn, hasMounted)

  return (
    <div
      className={`@container/entry min-w-0 rounded-lg border px-3 py-2 transition-colors tabular-nums ${isKillingBlow(entry) ? 'border-red-600 bg-[color-mix(in_srgb,var(--danger)_8%,var(--card-bg))] hover:border-red-500' : 'border-(--card-border) bg-(--card-bg) hover:border-accent-wh40k'}`}
    >
      <div
        className={`hidden min-w-0 items-center gap-2 text-sm @min-[63rem]/entry:grid ${desktopGridClassName}`}
      >
        <span className="inline-flex flex-col items-center gap-1 text-xs text-secondary-wh40k">
          <Kind aria-hidden className={'size-4 ' + damageClassName} />
          {entry.damageType ?? 'Battle'}
        </span>
        {desktopPrimary}
        {desktopSecondary}
        <div className="flex min-h-[24px] min-w-0 items-center justify-start">
          {entry.categories &&
          entry.categories.some((category) => category !== 'Other') ? (
            <MultipleCategoryBadges categories={entry.categories} />
          ) : (
            <span aria-hidden />
          )}
        </div>
        <div className="flex min-h-[24px] min-w-0 flex-wrap items-center -space-x-1 @min-[68rem]/entry:-space-x-1.5">
          {hasUnits ? (
            <HeroTeamIcons
              heroes={heroes}
              machine={machine}
              heroMappings={heroMappings}
              size="sm"
            />
          ) : (
            <span aria-hidden />
          )}
        </div>
        <div
          className={`text-right font-bold ${damageClassName}`}
          title={detail}
        >
          <span className="block text-xs font-normal text-secondary-wh40k">
            Damage
          </span>
          {damage}
          {finish}
        </div>
        <Comparison label="Guild" value={guildPct} />
        <Comparison label="Cluster" value={clusterCode ? clusterPct : null} />
        <div className="text-right">
          <RemainingHealth entry={entry} />
        </div>
        <div className="text-right text-xs text-balance text-secondary-wh40k">
          {clock}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1 @min-[63rem]/entry:hidden">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-1">
          <span className="flex items-center gap-1.5 text-xs font-medium text-secondary-wh40k">
            <Kind aria-hidden className={'size-4 ' + damageClassName} />
            {entry.damageType ?? 'Battle'}
            {finish && ' · Killing blow'}
          </span>
          <span
            className={'font-semibold tabular-nums ' + damageClassName}
            title={detail}
          >
            {damage}
            {finish}
            <span className="sr-only"> damage</span>
          </span>
        </div>
        {mobileIdentity}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-wh40k">
          <RemainingHealth entry={entry} />
          <span>{clock}</span>
        </div>
        {(guildPct != null || (clusterPct != null && clusterCode)) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary-wh40k">
            <span>Player avg. vs</span>
            {guildPct != null && <Comparison label="Guild" value={guildPct} />}
            {clusterCode && clusterPct != null && (
              <Comparison label="Cluster" value={clusterPct} />
            )}
          </div>
        )}
        {entry.categories &&
          entry.categories.some((category) => category !== 'Other') && (
            <div className="flex items-center">
              <MultipleCategoryBadges categories={entry.categories} />
            </div>
          )}
        {hasUnits && (
          <div className="mt-1 w-full border-t border-(--card-border) pt-1.5">
            <div className="flex flex-wrap items-center justify-start gap-1">
              <HeroTeamIcons
                heroes={heroes}
                machine={machine}
                heroMappings={heroMappings}
                size="lg"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

interface BattleLogTableProps {
  onRetry?: () => void
  onRetryDetails?: () => void
  loading: boolean
  isEmpty: boolean
  totalCount: number
  page: number
  setPage: (p: number) => void
  pageSize: number
  loadingMessage?: string
  emptyTitle?: string
  emptyDescription?: string
  children: ReactNode
  /** Sizes the scroll area to the viewport, 'none' renders full height with no inner scroll. */
  maxHeight?: string
}

export function BattleLogTable({
  onRetry,
  onRetryDetails,
  loading,
  isEmpty,
  totalCount,
  page,
  setPage,
  pageSize,
  loadingMessage = 'Loading battle log...',
  emptyTitle = 'No Data Available',
  emptyDescription = 'No records match your search',
  children,
  maxHeight = 'clamp(18rem, 68dvh, 42rem)'
}: BattleLogTableProps) {
  return (
    <>
      <BattleLogPagination
        page={page}
        setPage={setPage}
        pageSize={pageSize}
        totalCount={totalCount}
        loading={loading}
      />

      {onRetryDetails && !loading && !onRetry && (
        <div
          role="status"
          className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) px-3 text-sm text-secondary-wh40k"
        >
          <span>Some comparisons or team details are unavailable.</span>
          <button
            className="min-h-11 rounded-lg px-2 font-semibold text-primary-wh40k underline underline-offset-2 hover:bg-(--hover-bg)"
            type="button"
            onClick={onRetryDetails}
          >
            Retry details
          </button>
        </div>
      )}
      {loading ? (
        <div role="status" className="py-6">
          <TableSkeleton rows={Math.min(pageSize, 6)} columns={6} />
          <p className="mt-4 text-center text-secondary-wh40k">
            {page > 0 ? `Loading page ${page + 1}...` : loadingMessage}
          </p>
        </div>
      ) : onRetry ? (
        <div
          role="status"
          className="grid justify-items-center gap-2 py-5 text-sm"
        >
          <p className="font-semibold">Battle log unavailable</p>
          <button
            type="button"
            className="min-h-11 rounded-lg border border-(--card-border) px-3 font-medium hover:bg-(--hover-bg)"
            aria-label="Retry battle log"
            onClick={onRetry}
          >
            Retry
          </button>
          {page > 0 && (
            <button
              type="button"
              onClick={() => setPage(0)}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold underline underline-offset-2 hover:bg-(--hover-bg)"
            >
              First page
            </button>
          )}
        </div>
      ) : isEmpty ? (
        page > 0 ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-2 p-3 text-sm text-secondary-wh40k"
          >
            No battles on this page.
            <button
              type="button"
              onClick={() => setPage(0)}
              className="min-h-11 rounded-lg px-3 font-semibold text-primary-wh40k underline underline-offset-2 hover:bg-(--hover-bg)"
            >
              First page
            </button>
          </div>
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )
      ) : (
        <div
          className="space-y-1 scroll-pt-12 scroll-pb-1 [scrollbar-gutter:stable]"
          tabIndex={maxHeight === 'none' ? undefined : 0}
          role={maxHeight === 'none' ? undefined : 'region'}
          aria-label={maxHeight === 'none' ? undefined : 'Battle results'}
          style={
            maxHeight === 'none' ? undefined : { maxHeight, overflowY: 'auto' }
          }
        >
          {children}
        </div>
      )}
    </>
  )
}
