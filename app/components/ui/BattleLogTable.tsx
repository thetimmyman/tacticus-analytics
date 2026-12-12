'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import {
  MechanicusEmptyState as EmptyState,
  TableSkeleton
} from '@tacticus/ui-kit'
import { formatDamage } from '@tacticus/app-core/formatters'
import MultipleCategoryBadges from '@/app/components/MultipleCategoryBadges'
import {
  formatDamagePercentage,
  getDamagePercentageColor
} from '@/app/lib/utils/damage-comparison'
import { getBattleLogPerformancePcts } from '@/app/lib/utils/battle-log-performance'
import {
  formatBattleLogTime,
  getDamageTypeIcon,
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
}

export function BattleLogControls<T extends string>({
  options,
  value,
  onChange,
  pageSize,
  onPageSizeChange,
  pageSizes
}: BattleLogControlsProps<T>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div
        role="group"
        aria-label="Battle type"
        className="flex flex-wrap gap-1"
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
              className={`min-h-11 min-w-11 rounded-lg px-3 py-1 text-sm transition-colors ${active ? `${option.activeClassName} font-medium` : 'bg-(--card-bg) text-secondary-wh40k hover:inset-ring-1'}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      <label className="flex items-center gap-2">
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
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous battles"
          onClick={() => setPage(Math.max(0, page - 1))}
          disabled={page === 0 || loading}
          className="grid size-11 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ChevronLeft size={17} aria-hidden />
        </button>
        <span className="text-xs text-primary-wh40k px-2">
          {page + 1}/{totalPages}
        </span>
        <button
          type="button"
          aria-label="Next battles"
          onClick={() => setPage(page + 1)}
          disabled={page >= totalPages - 1 || loading}
          className="grid size-11 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ChevronRight size={17} aria-hidden />
        </button>
      </div>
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
  const imgClass =
    size === 'sm'
      ? 'inline-block w-auto h-5 md:h-6 lg:h-7 max-w-7'
      : 'inline-block w-auto h-10 max-w-10'
  const fallbackClass =
    size === 'sm'
      ? 'w-5 h-5 md:w-6 md:h-6 lg:w-7 lg:h-7 bg-(--card-bg) rounded-sm flex items-center justify-center text-xs'
      : 'w-10 h-10 bg-(--card-bg) rounded-sm flex items-center justify-center text-sm'
  const imgSize = size === 'sm' ? 32 : 48

  const renderIcon = (unitId: string) => {
    const mapping = heroMappings.get(unitId)
    return mapping?.web_icon_url ? (
      <img
        src={mapping.web_icon_url}
        alt={mapping.display_name || unitId}
        title={mapping.display_name || unitId}
        width={imgSize}
        height={imgSize}
        className={imgClass}
        loading="lazy"
      />
    ) : (
      <div className={fallbackClass}>{unitId.charAt(0)}</div>
    )
  }

  return (
    <>
      {heroes.map((heroId) => (
        <span key={heroId} className="shrink-0">
          {renderIcon(heroId)}
        </span>
      ))}
      {machine && <span className="shrink-0">{renderIcon(machine)}</span>}
    </>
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
  desktopGridClassName: string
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
  desktopGridClassName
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
  const damageClassName =
    entry.damageType === 'Bomb' ? 'text-red-400' : 'text-(--accent)'

  return (
    <div
      className={`@container/entry min-w-0 rounded-lg border px-3 py-2 transition-colors tabular-nums ${isKillingBlow(entry) ? 'border-red-600 bg-[color-mix(in_srgb,var(--danger)_8%,var(--card-bg))] hover:border-red-500' : 'border-(--card-border) bg-(--card-bg) hover:border-accent-wh40k'}`}
    >
      <div
        className={`hidden min-w-0 items-center gap-2 text-sm @min-[62rem]/entry:grid ${desktopGridClassName}`}
      >
        <span
          role="img"
          aria-label={entry.damageType ?? 'Battle'}
          className="text-lg"
        >
          {getDamageTypeIcon(entry.damageType)}
        </span>
        {desktopPrimary}
        {desktopSecondary}
        <div className="flex min-h-[24px] min-w-0 items-center justify-start">
          {entry.categories &&
          entry.categories.some((category) => category !== 'Other') ? (
            <MultipleCategoryBadges categories={entry.categories} />
          ) : (
            <span className="text-transparent">-</span>
          )}
        </div>
        <div className="flex min-h-[24px] min-w-0 flex-wrap items-center gap-0.5">
          {hasUnits ? (
            <HeroTeamIcons
              heroes={heroes}
              machine={machine}
              heroMappings={heroMappings}
              size="sm"
            />
          ) : (
            <span className="text-xs text-secondary-wh40k">-</span>
          )}
        </div>
        <div className={`text-right font-bold ${damageClassName}`}>
          {formatDamage(entry.damageDealt)}
          {isKillingBlow(entry) && (
            <span
              role="img"
              aria-label="Killing blow"
              className="ml-1 text-yellow-400"
            >
              {'\uD83D\uDC80'}
            </span>
          )}
        </div>
        <div
          className={`text-right text-xs font-medium ${getDamagePercentageColor(guildPct)}`}
          title="vs Guild (player stats)"
        >
          {formatDamagePercentage(guildPct)}
        </div>
        <div
          className={`text-right text-xs font-medium ${getDamagePercentageColor(clusterPct)}`}
          title="vs Cluster (player stats)"
        >
          {clusterCode ? formatDamagePercentage(clusterPct) : '--'}
        </div>
        <div className="text-right text-xs text-secondary-wh40k">
          HP:{' '}
          <span className="text-red-400">
            {formatDamage(entry.remainingHp)}
          </span>
        </div>
        <div className="text-right text-xs text-secondary-wh40k">
          {formatBattleLogTime(entry.completedOn, hasMounted)}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1 @min-[62rem]/entry:hidden">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-1">
          <span className="flex items-center gap-1.5 text-xs font-medium text-secondary-wh40k">
            <span aria-hidden>{getDamageTypeIcon(entry.damageType)}</span>
            {entry.damageType ?? 'Battle'}
            {isKillingBlow(entry) && ' · Killing blow'}
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <span className={`font-bold ${damageClassName}`}>
              {formatDamage(entry.damageDealt)}
              {isKillingBlow(entry) && (
                <span
                  role="img"
                  aria-label="Killing blow"
                  className="ml-1 text-yellow-400"
                >
                  {'\uD83D\uDC80'}
                </span>
              )}
            </span>
            {guildPct !== null && (
              <span
                className={`text-xs font-medium ${getDamagePercentageColor(guildPct)}`}
                title="vs Guild (player stats)"
              >
                {formatDamagePercentage(guildPct)}
              </span>
            )}
          </div>
        </div>
        {mobileIdentity}
        <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs">
          <span className="text-secondary-wh40k">
            HP Left:{' '}
            <span className="text-red-400">
              {formatDamage(entry.remainingHp)}
            </span>
          </span>
          <span className="text-secondary-wh40k">
            {formatBattleLogTime(entry.completedOn, hasMounted)}
          </span>
        </div>
        {entry.categories &&
          entry.categories.some((category) => category !== 'Other') && (
            <div className="flex items-center">
              <MultipleCategoryBadges categories={entry.categories} />
            </div>
          )}
        {hasUnits && (
          <div className="mt-2 w-full border-t border-(--card-border) pt-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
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
  /** Defaults to 600px; 'none' renders full height with no inner scroll. */
  maxHeight?: string
}

export function BattleLogTable({
  onRetry,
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
  maxHeight = '600px'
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
        </div>
      ) : isEmpty ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div
          className="space-y-1"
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
