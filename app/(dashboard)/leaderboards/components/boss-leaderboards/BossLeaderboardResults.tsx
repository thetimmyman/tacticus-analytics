'use client'

import { useMemo } from 'react'
import { ClientDate, Panel, EmptyState } from '@tacticus/ui-kit'
import { Trophy } from 'lucide-react'
import { RankBadge } from '../overall-leaderboard/RankHistory'
import { formatNumber } from '@tacticus/app-core/formatters'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import {
  MobileCardList,
  type MobileCardListItem
} from '@/app/components/ui/MobileCardList'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import { BossLink } from '@/app/components/ui/BossLink'
import MultipleCategoryBadges from '@/app/components/MultipleCategoryBadges'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import type { HeroMapping } from '@/app/lib/utils/battle-log-helpers'
import { stableBossPlayerId } from '../../lib/boss-player-aggregates'
import { BossLeaderboardTeam } from './BossLeaderboardTeam'
import {
  getLevelDisplay,
  getEncounterDisplayName,
  type BossLeaderboardEntry,
  type BossLeaderboardTableRow,
  type BossSummary,
  type RankBy
} from './model'

interface BossLeaderboardResultsProps {
  season?: string
  activeLevel: string
  selectedBoss: BossSummary | null
  rankBy: RankBy
  failed?: boolean
  missingAverages?: boolean
  retry?: () => void
  displayLap?: (index: number) => number
  loading: boolean
  entries: BossLeaderboardEntry[]
  heroMappings: Map<string, HeroMapping>
  guildLabels: Record<string, string>
  userGuild: string
}

export function BossLeaderboardResults({
  season,
  activeLevel,
  selectedBoss,
  rankBy,
  loading,
  failed,
  missingAverages,
  retry,
  displayLap,
  entries,
  heroMappings,
  guildLabels,
  userGuild
}: BossLeaderboardResultsProps) {
  const desktopRows = useMemo<BossLeaderboardTableRow[]>(
    () => entries.map((entry, index) => ({ ...entry, rank: index + 1 })),
    [entries]
  )

  const renderGuild = (code: string) =>
    guildLabels[code] ?? formatGuildDisplayLabel(null, code)
  const playerLink = (entry: BossLeaderboardTableRow) => (
    <PlayerLink
      guild={entry.Guild}
      season={season}
      playerName={entry.displayName}
      className="inline-flex min-h-11 items-center font-semibold text-primary-wh40k wrap-anywhere"
    >
      {entry.displayName}
    </PlayerLink>
  )
  const guild = (entry: BossLeaderboardTableRow) => (
    <span className="text-xs text-secondary-wh40k wrap-anywhere">
      {entry.Guild === userGuild && (
        <span
          className="mr-1.5 inline-block size-2 rounded-full bg-(--accent)"
          title="Your guild"
        >
          <span className="sr-only">Your guild</span>
        </span>
      )}
      {renderGuild(entry.Guild)}
    </span>
  )
  const lap = (entry: BossLeaderboardTableRow) =>
    entry.loopIndex >= 0
      ? (displayLap?.(entry.loopIndex) ?? entry.loopIndex)
      : '—'
  const categories = (entry: BossLeaderboardTableRow) =>
    entry.categories?.length ? (
      <MultipleCategoryBadges
        categories={entry.categories}
        className="max-w-full wrap-anywhere"
      />
    ) : null
  const entryKey = (entry: BossLeaderboardTableRow) =>
    [
      stableBossPlayerId(entry),
      entry.rank,
      entry.damageDealt,
      entry.completedOn
    ].join('-')
  const amount = (entry: BossLeaderboardTableRow, kind: RankBy) =>
    kind === 'max' ? entry.damageDealt : entry.avgDamage
  const top = desktopRows[0] ? amount(desktopRows[0], rankBy) : null
  const value = (entry: BossLeaderboardTableRow, kind: RankBy) => {
    const damage = amount(entry, kind)
    return damage != null ? formatNumber(Math.round(damage), 2) : '—'
  }
  const reading = (entry: BossLeaderboardTableRow, kind: RankBy) => {
    const current = rankBy === kind
    const damage = amount(entry, kind)
    return (
      <span
        className={
          current
            ? 'block font-bold text-primary-wh40k'
            : 'block text-secondary-wh40k'
        }
      >
        {value(entry, kind)}
        {current && damage != null && top != null && top > 0 && (
          <span
            className="mt-1 block h-1 w-full rounded-full bg-(--card-border)"
            aria-hidden
          >
            <span
              className="block h-full rounded-full bg-(--accent)"
              style={{ width: (damage / top) * 100 + '%' }}
            />
          </span>
        )}
      </span>
    )
  }
  const battles = (entry: BossLeaderboardTableRow) =>
    entry.avgBattleCount == null ? null : (
      <span className="text-xs text-secondary-wh40k">
        {entry.avgBattleCount}{' '}
        {entry.avgBattleCount === 1 ? 'battle' : 'battles'}
      </span>
    )
  const date = (entry: BossLeaderboardTableRow) =>
    entry.completedOn ? (
      <ClientDate date={entry.completedOn} format="date" />
    ) : (
      '—'
    )

  const desktopColumns: DataTableColumn<BossLeaderboardTableRow>[] = [
    {
      key: 'player',
      header: 'Player',
      sortable: false,
      className: 'w-40',
      render: playerLink
    },
    {
      key: 'rank',
      header: '#',
      sortable: false,
      className: 'w-14',
      render: (entry) => <RankBadge rank={entry.rank} />
    },
    {
      key: 'maxDamage',
      header: 'Max Damage',
      sortable: false,
      className: 'w-24',
      render: (entry) => reading(entry, 'max')
    },
    {
      key: 'avgDamage',
      header: 'Avg Damage',
      sortable: false,
      className: 'w-26',
      render: (entry) => (
        <>
          {reading(entry, 'avg')}
          {battles(entry)}
        </>
      )
    },
    {
      key: 'team',
      header: 'Team',
      sortable: false,
      className: 'w-64',
      render: (entry) => (
        <BossLeaderboardTeam
          variant="desktop"
          entry={entry}
          heroMappings={heroMappings}
        />
      )
    },
    {
      key: 'guild',
      header: 'Guild',
      sortable: false,
      className: 'w-32',
      render: guild
    },
    {
      key: 'category',
      header: 'Category',
      sortable: false,
      className: 'w-29',
      render: (entry) => categories(entry) ?? '—'
    },
    {
      key: 'level',
      header: 'Level',
      sortable: false,
      className: 'w-14',
      render: (entry) => getLevelDisplay(entry.set, entry.rarity)
    },
    {
      key: 'loop',
      header: 'Lap',
      sortable: false,
      className: 'w-12',
      render: lap
    },
    {
      key: 'date',
      header: 'Date',
      sortable: false,
      className: 'w-25',
      render: date
    }
  ]

  const mobileItems: MobileCardListItem[] = desktopRows.map((entry) => ({
    id: entryKey(entry),
    title: (
      <span className="flex min-w-0 items-center gap-2">
        <RankBadge rank={entry.rank} />
        {playerLink(entry)}
      </span>
    ),
    state: (
      <span className="inline-flex min-h-11 min-w-16 items-center justify-end text-right text-base tabular-nums">
        <span className="w-full">
          <span className="sr-only">
            {rankBy === 'max' ? 'Max damage ' : 'Avg damage '}
          </span>
          {reading(entry, rankBy)}
        </span>
      </span>
    ),
    detail: (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          {guild(entry)}
          <span className="text-xs font-semibold text-secondary-wh40k">
            {rankBy === 'avg'
              ? 'Max ' + value(entry, 'max')
              : entry.avgDamage == null
                ? null
                : 'Avg ' + value(entry, 'avg')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-(--card-border) pt-2">
          <BossLeaderboardTeam
            entry={entry}
            heroMappings={heroMappings}
            variant="mobile"
          />
          {categories(entry)}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary-wh40k">
          {battles(entry)}
          {entry.loopIndex >= 0 && <span>Lap {lap(entry)}</span>}
          {entry.completedOn && <span className="ml-auto">{date(entry)}</span>}
        </div>
      </div>
    )
  }))

  const retryButton = retry && (
    <button
      type="button"
      className="min-h-11 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
      onClick={retry}
    >
      Retry boss results
    </button>
  )
  return (
    <Panel flush aria-label="Boss standings">
      {selectedBoss && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-(--card-border) px-(--kit-pad) py-1.5">
          <h3 className="flex min-w-0 flex-wrap items-center gap-x-2 font-bold text-primary-wh40k">
            <BossLink
              season={season}
              bossName={selectedBoss.Name}
              showPortrait
              portraitSize="small"
              className="inline-flex min-h-11 items-center text-base wrap-anywhere"
            >
              {getEncounterDisplayName(
                selectedBoss.Name,
                selectedBoss.encounterId
              )}
            </BossLink>
            {activeLevel && (
              <span className="rounded-md border border-(--card-border) px-1.5 py-0.5 text-xs text-secondary-wh40k">
                {activeLevel}
              </span>
            )}
          </h3>
          <p className="sr-only">
            {rankBy === 'max'
              ? 'Top 20 Damage Dealers'
              : 'Top 20 Average Damage'}
          </p>
        </div>
      )}
      {loading ? (
        <div aria-busy="true" className="space-y-2 p-(--kit-pad)">
          <span role="status" className="sr-only">
            Loading boss results…
          </span>
          {['first', 'second', 'third', 'fourth', 'fifth'].map((id) => (
            <div
              key={id}
              className="h-14 animate-pulse rounded-lg bg-(--bg-secondary) motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : failed ? (
        <EmptyState title="Boss standings unavailable" action={retryButton}>
          <span role="alert">Could not load these results. Try again.</span>
        </EmptyState>
      ) : missingAverages && rankBy === 'avg' ? (
        <EmptyState title="Averages unavailable" action={retryButton}>
          <span role="alert">
            Switch to Max Damage to view recorded hits or retry the averages.
          </span>
        </EmptyState>
      ) : !entries.length ? (
        <EmptyState
          icon={Trophy}
          size="sm"
          title={
            selectedBoss ? 'No qualifying attacks' : 'No encounters to show'
          }
        >
          {selectedBoss
            ? 'Choose a different encounter or scoring method.'
            : 'Check the selected filters or season.'}
        </EmptyState>
      ) : (
        <>
          <p
            className="px-(--kit-pad) py-2 text-xs text-secondary-wh40k"
            role="status"
          >
            {entries.length === 20
              ? 'Top 20'
              : `${entries.length} ${entries.length === 1 ? 'result' : 'results'}`}{' '}
            ·{' '}
            {rankBy === 'max'
              ? 'Best hit per player and team.'
              : 'Average per player. Team shown for the strongest recorded hit.'}
            {missingAverages && ' Averages unavailable.'}
          </p>
          <MobileCardList items={mobileItems} className="lg:hidden p-2 pt-0" />
          <div className="hidden lg:block">
            <DataTable
              columns={desktopColumns}
              rows={desktopRows}
              rowKey={entryKey}
              density="compact"
              stickyHeader
              tableClassName="table-fixed min-w-[1120px]"
            />
          </div>
        </>
      )}
    </Panel>
  )
}
