export interface MetaTrend {
  meta_team: string
  current_season: string
  previous_season: string
  current_avg_p90: number
  previous_avg_p90: number
  current_usage: number
  previous_usage: number
  current_lineups?: number
  previous_lineups?: number
  damage_delta: number
  damage_delta_pct: number
  usage_delta: number
  usage_delta_pct: number
  trend: 'rising' | 'falling' | 'stable'
}

export interface OffMetaGem {
  team_hash: string
  team_composition: string
  meta_team: string | null
  boss_type: string
  rarity: string
  rarity_set: string | null
  set_num: number
  encounter_index: number
  sub_boss_name: string
  damage_p90: number
  attack_count: number
  efficiency_score: number
}

export type TrendMetric = 'damage' | 'usage'

export type TrendsResponse = {
  current_season: string
  previous_season: string
  trends: MetaTrend[]
  off_meta_gems: OffMetaGem[]
  off_meta_unavailable?: boolean
}

export function chooseTrendStage(
  explicit: string,
  stages: readonly string[],
  selected: ReadonlySet<string>
) {
  // Preserve links to an individual stage, but do not choose the first of several.
  const stage = explicit || (selected.size === 1 ? Array.from(selected)[0] : '')
  return stage && stages.includes(stage) ? stage : 'all'
}

/** A missing season has zero usage in the legacy payload. Only measured values can move. */
export function seasonChanges(rows: readonly MetaTrend[], metric: TrendMetric) {
  return rows
    .map((row) => {
      const current =
        row.current_usage > 0
          ? metric === 'usage'
            ? row.current_usage
            : row.current_avg_p90
          : null
      const previous =
        row.previous_usage > 0
          ? metric === 'usage'
            ? row.previous_usage
            : row.previous_avg_p90
          : null
      const delta =
        current !== null && previous !== null ? current - previous : null
      const percent =
        delta !== null && previous !== null && previous > 0
          ? (100 * delta) / previous
          : null
      return { team: row.meta_team, previous, current, percent, delta, row }
    })
    .sort((a, b) => {
      if (a.percent === null && b.percent !== null) return 1
      if (b.percent === null && a.percent !== null) return -1
      return (
        (b.percent ?? 0) - (a.percent ?? 0) ||
        a.team.localeCompare(b.team, 'en')
      )
    })
}
