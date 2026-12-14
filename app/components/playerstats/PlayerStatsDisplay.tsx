'use client'
import { VS_GUILD_NA } from '@/app/lib/player-stats/display-scores'

import { useId, useState } from 'react'
import { Button, EmptyState, Panel } from '@tacticus/ui-kit'
import {
  ChartColumn,
  Clock3,
  History,
  LayoutDashboard,
  Users,
  UserRound
} from 'lucide-react'
import { PageTabsSubnav } from '@/app/components/navigation/PageTabsSubnav'
import { PlayerOverview, HistoricalPerformanceSection } from './OverviewTab'
import type { HistoricalPerformanceData } from './HistoricalPerformanceSection'
import { ProfileTab } from './ProfileTab'
import { RaidTeamsTab } from './RaidTeamsTab'
import { canManageHeraldRole } from '@/app/lib/auth/role-predicates'
import { DamageTrendsChart } from './DamageTrendsChart'
import type {
  PlayerStats,
  TokenAvailability,
  BossAssignmentDetails,
  PlayerMapping,
  LoadingStatus
} from './types'

const sections = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'seasons', label: 'Seasons', icon: History },
  { value: 'damage', label: 'Damage', icon: ChartColumn },
  { value: 'teams', label: 'Teams', icon: Users },
  { value: 'profile', label: 'Profile', icon: UserRound }
] as const

interface PlayerStatsDisplayProps {
  playerStats: PlayerStats
  tokenAvailability: TokenAvailability | null
  assignments: BossAssignmentDetails | null
  playerMapping: PlayerMapping | null
  playerName: string
  guildName: string
  resolvedGuildCode: string
  selectedSeason: string
  userRole: string
  clusterCode: string
  historicalPerformanceData: HistoricalPerformanceData | null
  historyStatus?: LoadingStatus
  retryHistory?: () => void
  userGuildCode?: string
  userGuildName?: string
}

export function PlayerStatsDisplay({
  playerStats,
  tokenAvailability,
  assignments,
  playerMapping,
  playerName,
  guildName,
  resolvedGuildCode,
  selectedSeason,
  userRole,
  clusterCode,
  historicalPerformanceData,
  historyStatus,
  retryHistory,
  userGuildCode = '',
  userGuildName = ''
}: PlayerStatsDisplayProps) {
  const hasValidCluster =
    Boolean(clusterCode) ||
    (playerStats.hasClusterComparison === true &&
      Number.isFinite(playerStats.vsClusterAvg) &&
      playerStats.vsClusterAvg !== VS_GUILD_NA) ||
    (playerStats.totalPlayersInCluster ?? 0) > 0 ||
    (playerStats.clusterRanking ?? 0) > 0

  const [activeTab, setActiveTab] = useState('overview')
  const group = useId()
  const tabs = sections.map(({ icon: Icon, ...section }) => ({
    ...section,
    id: group + '-tab-' + section.value,
    controls: group + '-panel-' + section.value,
    icon: <Icon aria-hidden className="size-4" />
  }))
  function showHistory() {
    setActiveTab('seasons')
    const target = document.getElementById(group + '-tab-seasons')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'nearest' })
  }

  function currentReport() {
    switch (activeTab) {
      case 'overview':
        return (
          <PlayerOverview
            onSeeHistory={showHistory}
            playerStats={playerStats}
            tokenAvailability={tokenAvailability}
            hasValidCluster={hasValidCluster}
            selectedSeason={selectedSeason}
            playerName={playerName}
            playerId={playerMapping?.player_id}
            guildCode={resolvedGuildCode}
            userGuildCode={userGuildCode}
            userGuildName={userGuildName}
            guildName={guildName}
          />
        )
      case 'teams':
        return (
          <RaidTeamsTab
            playerName={playerName}
            guildCode={resolvedGuildCode}
            guildLink={
              canManageHeraldRole(userRole) &&
              !!userGuildCode &&
              userGuildCode === resolvedGuildCode
            }
          />
        )
      case 'profile':
        return (
          <ProfileTab
            playerMapping={playerMapping}
            assignments={assignments}
            selectedSeason={selectedSeason}
            resolvedGuildCode={resolvedGuildCode}
            resolvedGuildName={guildName}
          />
        )
      case 'damage':
        return (
          <DamageTrendsChart
            selectedSeason={selectedSeason}
            playerName={playerName}
            guildCode={resolvedGuildCode}
          />
        )
      case 'seasons':
        if (historyStatus === 'loading')
          return (
            <Panel>
              <p role="status" className="text-sm text-secondary-wh40k">
                Loading season history…
              </p>
            </Panel>
          )
        if (historyStatus === 'error')
          return (
            <Panel>
              <EmptyState
                icon={Clock3}
                size="sm"
                title="Season history unavailable"
                action={
                  retryHistory && (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={retryHistory}
                    >
                      Retry history
                    </Button>
                  )
                }
              >
                <span role="alert">
                  Could not load past results. This season’s report is still
                  available in Overview.
                </span>
              </EmptyState>
            </Panel>
          )
        if (historicalPerformanceData?.seasons.length)
          return (
            <HistoricalPerformanceSection
              key={JSON.stringify([
                resolvedGuildCode,
                playerName,
                selectedSeason
              ])}
              data={historicalPerformanceData}
              hasValidCluster={hasValidCluster}
              selectedSeason={selectedSeason}
            />
          )
        return (
          <Panel>
            <EmptyState icon={History} title="No season history" size="sm">
              Recorded seasons will appear here once the player has qualifying
              battles.
            </EmptyState>
          </Panel>
        )
      default:
        return null
    }
  }
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PageTabsSubnav
        ariaLabel="Player Stats sections"
        value={activeTab}
        onValueChange={setActiveTab}
        tabs={tabs}
        className="max-sm:[&_nav]:min-w-0 max-sm:[&_nav]:space-x-0 max-sm:[&_button]:flex-auto max-sm:[&_button]:justify-center max-sm:[&_button]:px-1 max-sm:[&_button>span:first-child]:hidden"
      />
      {tabs.map((tab) => (
        <section
          role="tabpanel"
          aria-labelledby={tab.id}
          id={tab.controls}
          key={tab.value}
          className="min-w-0"
          hidden={tab.value !== activeTab}
        >
          {tab.value === activeTab && currentReport()}
        </section>
      ))}
    </div>
  )
}
