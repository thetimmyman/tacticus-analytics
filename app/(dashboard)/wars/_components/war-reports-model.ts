import {
  buildPhaseFromMatch,
  buildEstimatedPhaseFromMatch
} from '@/app/lib/war/timing/phase-calculator'

export interface WarMatch {
  id: string
  war_id: string
  opponent_guild_code?: string | null
  opponent_guild_name: string
  war_status: string
  opponent_is_unknown?: boolean
  guild_score: number | null
  opponent_score: number | null
  war_result: string | null
  war_start_date: string | null
  war_end_date: string | null
  war_season: number | null
  battlefield_level: number | null
  raw_loki_data?: unknown
}

export function knownOpponent(match: WarMatch) {
  const name = match.opponent_guild_name?.trim()
  return (
    !!name &&
    name.toLowerCase() !== 'unknown opponent' &&
    !match.opponent_is_unknown
  )
}

export function scoreMargin(match: WarMatch) {
  const { guild_score: us, opponent_score: them } = match
  return us == null || them == null ? null : us - them
}

export function warSchedule(
  current: WarMatch | undefined,
  latest: WarMatch | undefined,
  now: number
) {
  if (current) return buildPhaseFromMatch(current, now)
  if (!latest) return null
  const estimate = buildEstimatedPhaseFromMatch(latest, now)
  return estimate?.phase === 'active' ? null : estimate
}

export function resultOf(match: WarMatch) {
  const result = match.war_result
  return result === 'win' || result === 'loss' || result === 'draw'
    ? result
    : 'unknown'
}

export function reportTime(match: WarMatch) {
  const time = Date.parse(match.war_end_date || match.war_start_date || '')
  return Number.isFinite(time) ? time : 0
}

export function warHistory(matches: WarMatch[]) {
  return matches
    .filter((m) => m.war_status === 'completed' && knownOpponent(m))
    .sort((a, b) => reportTime(b) - reportTime(a))
}

export function calculateWarStats(matches: WarMatch[]) {
  const completed = warHistory(matches)
  const wins = completed.filter((m) => resultOf(m) === 'win').length
  const losses = completed.filter((m) => resultOf(m) === 'loss').length
  const draws = completed.filter((m) => resultOf(m) === 'draw').length
  const decided = wins + losses + draws

  const latest = completed[0]?.war_result
  const streak = latest === 'win' || latest === 'loss' ? latest : null
  let length = 0
  if (streak)
    for (const match of completed) {
      if (match.war_result !== streak) break
      length++
    }

  const margins = completed.flatMap((match) => {
    const margin = scoreMargin(match)
    return margin === null || resultOf(match) === 'unknown' ? [] : [margin]
  })
  const mean = margins.length
    ? Math.round(margins.reduce((a, b) => a + b, 0) / margins.length)
    : null
  return {
    total_wars: completed.length,
    decided,
    scored: margins.length,
    wars_won: wins,
    wars_lost: losses,
    wars_drawn: draws,
    win_rate: decided ? (wins / decided) * 100 : null,
    current_streak: length,
    streak_type: streak,
    avg_score_differential: mean === 0 ? 0 : mean,
    recent_form: completed
      .slice(0, 5)
      .map(
        (m) => ({ win: 'W', loss: 'L', draw: 'D', unknown: '–' })[resultOf(m)]
      )
      .join('')
  }
}

export type WarStats = ReturnType<typeof calculateWarStats>
