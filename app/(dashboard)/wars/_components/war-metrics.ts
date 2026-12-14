import { isAttemptWin, isFailedAttack } from '@/app/lib/war/battle-signals'
import type {
  AttemptRow,
  PlayerActivity,
  PlayerAgg,
  WarMember,
  WarRow
} from './war-analytics-types'

type Contributions = {
  name: string
  wars: Set<string>
  attempts: number
  wins: number
  score: number
  scored: number
}

export function measureBattles(
  wars: WarRow[],
  attempts: AttemptRow[],
  members: WarMember[]
) {
  const labels = new Map(members.map((m) => [m.playerId, m.label]))
  const playersById = new Map<string, Contributions>()
  let offenseAttempts = 0
  let offenseWins = 0
  let defenseAttempts = 0
  let defenseHolds = 0
  for (const row of attempts) {
    // The match reports use the opponent side for pre-flag records.
    if (row.is_guild_member !== true) {
      defenseAttempts++
      if (isFailedAttack(row)) defenseHolds++
      continue
    }
    offenseAttempts++
    const win = isAttemptWin(row)
    if (win) offenseWins++
    const name = row.player_name?.trim()
    const key =
      row.player_id?.trim() ||
      (name ? 'legacy-name:' + name.toLowerCase() : null)
    if (!key) continue
    const record = playersById.get(key) ?? {
      name: labels.get(key) ?? name ?? '',
      wars: new Set<string>(),
      attempts: 0,
      wins: 0,
      score: 0,
      scored: 0
    }
    if (!record.name && name) record.name = name
    record.wars.add(row.war_id)
    record.attempts++
    if (win) record.wins++
    if (row.score_earned != null) {
      record.score += row.score_earned
      record.scored++
    }
    playersById.set(key, record)
  }
  const players: PlayerAgg[] = [...playersById.entries()]
    .map(([playerId, r]) => ({
      playerId,
      player: r.name || 'Unknown player',
      wars: r.wars.size,
      attempts: r.attempts,
      wins: r.wins,
      scored: r.scored,
      score: r.scored ? r.score : null,
      avgScore: r.scored ? r.score / r.scored : null,
      winRate: (100 * r.wins) / r.attempts
    }))
    .sort(
      (a, b) =>
        (b.score ?? -1) - (a.score ?? -1) ||
        a.player.localeCompare(b.player, 'en-US')
    )
  const playerActivity: PlayerActivity[] = members
    .map(({ playerId, label }) => {
      const stats = playersById.get(playerId)
      // Newest first. Start at the member's first observed attack in this
      // range. No attacks means there is no eligibility window to measure.
      let totalWars = 0
      if (stats)
        wars.forEach((war, index) => {
          if (stats.wars.has(war.war_id)) totalWars = index + 1
        })
      const warsParticipated = stats?.wars.size ?? 0
      const last = stats
        ? wars.find((w) => w.war_end_date && stats.wars.has(w.war_id))
        : undefined
      return {
        playerId,
        player: label,
        attempts: stats?.attempts ?? 0,
        wins: stats?.wins ?? 0,
        winRate: stats ? (100 * stats.wins) / stats.attempts : null,
        score: stats?.scored ? stats.score : null,
        scored: stats?.scored ?? 0,
        avgScore: stats?.scored ? stats.score / stats.scored : null,
        warsParticipated,
        totalWars,
        participationRate: totalWars
          ? (100 * warsParticipated) / totalWars
          : null,
        lastActiveWarDate: last?.war_end_date ?? null,
        warsInactive: Math.max(0, totalWars - warsParticipated)
      }
    })
    .sort(
      (a, b) =>
        (a.participationRate ?? 101) - (b.participationRate ?? 101) ||
        a.player.localeCompare(b.player, 'en-US')
    )
  return {
    players,
    playerActivity,
    offenseAttempts,
    offenseWins,
    defenseAttempts,
    defenseHolds
  }
}
export type BattleMetrics = ReturnType<typeof measureBattles>
