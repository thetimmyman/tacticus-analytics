import PlayerPerformanceClient from '@/app/components/performance/PlayerPerformanceClient'
import { PerformanceFAQ } from '@/app/components/performance'

interface PlayerPerformancePageProps {
  selectedGuild: string
  selectedSeason: string
  userGuild?: string
  userRole?: string
  canManageTargets?: boolean
}

export default function PlayerPerformanceContainer(
  props: PlayerPerformancePageProps
) {
  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PlayerPerformanceClient {...props} />
      <div id="member-guide" tabIndex={-1} className="min-w-0 rounded-xl">
        <PerformanceFAQ />
      </div>
    </div>
  )
}
