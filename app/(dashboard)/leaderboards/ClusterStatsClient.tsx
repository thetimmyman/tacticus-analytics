'use client'

import { useId, useState } from 'react'
import { PageHeader } from '@tacticus/ui-kit'
import BossLeaderboards from './components/BossLeaderboards'
import OverallLeaderboard from './components/OverallLeaderboard'
import MetaAnalysisClient from './meta-analysis/MetaAnalysisClient'
import { PageTabsSubnav } from '@/app/components/navigation/PageTabsSubnav'
import type { UserProfile } from '@/app/lib/auth'

interface ClusterStatsClientProps {
  profile: Pick<UserProfile, 'guild_code'>
  initialTab?: string
  latestSeason: string
}

// Public leaderboard surface; cluster analytics/management live under /guild-ops.
export default function ClusterStatsClient({
  profile,
  latestSeason,
  initialTab
}: ClusterStatsClientProps) {
  const id = useId()
  const tabs = [
    { value: 'overall', label: 'Overall' },
    { value: 'leaderboards', label: 'Bosses' },
    { value: 'meta-analysis', label: 'Meta analysis' }
  ].map((tab) => ({
    ...tab,
    id: id + '-tab-' + tab.value,
    controls: id + '-panel-' + tab.value
  }))
  const [activeTab, setActiveTab] = useState(
    () => tabs.find((tab) => tab.value === initialTab)?.value ?? 'overall'
  )
  const [mounted, setMounted] = useState(() => new Set([activeTab]))
  const select = (next: string) => {
    setActiveTab(next)
    setMounted((prior) => (prior.has(next) ? prior : new Set([...prior, next])))
    const url = new URL(window.location.href)
    if (next === 'overall') url.searchParams.delete('tab')
    else url.searchParams.set('tab', next)
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PageHeader title="Leaderboards" className="mb-0" />
      <PageTabsSubnav
        ariaLabel="Leaderboard sections"
        value={activeTab}
        onValueChange={select}
        tabs={tabs}
      />
      {tabs.map((tab) => (
        <div
          id={tab.controls}
          key={tab.value}
          role="tabpanel"
          aria-labelledby={tab.id}
          hidden={activeTab !== tab.value}
          className="min-w-0"
        >
          {mounted.has(tab.value) &&
            (tab.value === 'overall' ? (
              <OverallLeaderboard
                key={latestSeason}
                season={latestSeason}
                userGuild={profile.guild_code ?? ''}
              />
            ) : tab.value === 'leaderboards' ? (
              <BossLeaderboards
                key={latestSeason}
                initialSeason={latestSeason}
                userGuild={profile.guild_code ?? ''}
              />
            ) : (
              <MetaAnalysisClient initialSeason={latestSeason} />
            ))}
        </div>
      ))}
    </div>
  )
}
