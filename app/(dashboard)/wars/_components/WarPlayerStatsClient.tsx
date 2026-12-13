'use client'
import { Panel, Skeleton } from '@tacticus/ui-kit'
import GuildSummaryCard from './GuildSummaryCard'
import PlayerStatsTable from './PlayerStatsTable'
import { WarReadNotice } from './WarReadNotice'
import { useWarPlayers } from '../_hooks'
import type { GuildSummary, PlayerStats } from '../_types'

type Side = 'guild' | 'opponent'

function rate(numerator: number, denominator: number): number {
  return denominator > 0 ? Math.round((numerator / denominator) * 1000) / 10 : 0
}

// Attempt-weighted rates: structural zeros from one-sided rows would dilute a mean of rates.
export function buildGuildSummary(
  players: PlayerStats[],
  summaryName: string
): GuildSummary {
  return {
    guildName: summaryName,
    guildTag: '',
    totalScore: players.reduce((sum, p) => sum + p.attacks.points, 0),
    totalAttacks: players.reduce((sum, p) => sum + p.attacks.total, 0),
    perfectHits: players.reduce((sum, p) => sum + p.attacks.perfect, 0),
    totalDefenses: players.reduce((sum, p) => sum + p.defenses.total, 0),
    totalConceded: players.reduce((sum, p) => sum + p.defenses.conceded, 0),
    winRate: rate(
      players.reduce((sum, p) => sum + p.attacks.wins, 0),
      players.reduce((sum, p) => sum + p.attacks.total, 0)
    ),
    holdRate: rate(
      players.reduce((sum, p) => sum + p.defenses.holds, 0),
      players.reduce((sum, p) => sum + p.defenses.total, 0)
    )
  }
}

export default function WarPlayerStatsClient({
  warId,
  side
}: {
  warId: string
  side: Side
}) {
  const { data, isLoading, isFetching, error, refetch } = useWarPlayers(
    warId,
    side
  )
  const label = side === 'guild' ? 'Guild' : 'Opponent'
  const area = side + ' players'
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      {error && (
        <WarReadNotice
          area={area}
          stale={!!data?.length}
          busy={isFetching}
          retry={() => void refetch()}
        />
      )}
      {isLoading && (
        <div role="status" className="space-y-(--kit-gap)">
          <span className="sr-only">Loading {area}…</span>
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}
      {data && data.length > 0 && (
        <>
          <GuildSummaryCard
            summary={buildGuildSummary(data, label + ' Stats')}
          />
          <Panel title={label + ' Player Stats'} headingLevel={2}>
            <PlayerStatsTable
              key={warId + side}
              players={data}
              label={label + ' player stats'}
            />
          </Panel>
        </>
      )}
      {!error && !isLoading && data?.length === 0 && (
        <Panel title={label + ' Stats'} headingLevel={2}>
          <p className="text-sm text-secondary-wh40k">
            No player records have synced for this side. Attacks and defenses
            will appear here as they arrive.
          </p>
        </Panel>
      )}
    </div>
  )
}
