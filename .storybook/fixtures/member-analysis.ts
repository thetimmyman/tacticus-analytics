import type {
  MemberGapData,
  ScoringConfigResponse,
  TargetScore,
  ScoreStatus
} from '@/app/(dashboard)/roster-development/components/member-gap-analysis-shared'
const bosses = [
  'Magnus the Red',
  'Avatar of Khaine',
  'Riptide',
  'Ghazghkull Thraka',
  'Szarekh',
  'Rogal Dorn',
  'Tervigon (Gorgon)',
  'Screamer Killer',
  'Mortarion',
  'Hive Tyrant (Leviathan)'
]
const units = ['Bellator', 'Aethana', 'Calgar', 'Ragnar', 'Eldryon', 'Biovore']
const targets = bosses.map((name, index) => ({
  target_name: name,
  target_id: 'example-' + index
}))
const players = [
  ['Example Juniper', 0],
  ['Example Cedar', 2],
  ['Example Willow', 4],
  ['Example Altair', 5],
  ['Example Indigo', 6],
  ['Example Meridian with a long display name', 3],
  ['Example Opal', -1],
  ['Example Aster', -2]
] as const

export function createMemberExample() {
  let settings: ScoringConfigResponse = {
    guild_code: 'EXAMPLE',
    updated_at: '2026-03-01T01:02:03.000Z',
    config: {
      primary_source: 'global_thresholds',
      strength_target_rarity_set: 'M3',
      tier_optimal_pct: 100,
      tier_strong_pct: 80,
      tier_suitable_pct: 60
    },
    available_rarity_sets: ['M4', 'M3', 'M2', 'M1', 'L5', 'L4'],
    default_rarity_set: 'M4',
    configured_stage: 'M3',
    can_edit: true
  }
  let writes = 0
  function status(score: number): ScoreStatus {
    if (score >= settings.config.tier_optimal_pct) return 'optimal'
    if (score >= settings.config.tier_strong_pct) return 'strong'
    return score >= settings.config.tier_suitable_pct ? 'suitable' : 'weak'
  }
  const roster = (none: boolean): MemberGapData[] =>
    players.map(([name, count], index) => {
      const measured = count >= 0
      const scores: TargetScore[] =
        !measured || none
          ? []
          : targets.map((target, i) => {
              const passes =
                count === 6 || count === 0
                  ? count
                  : i % 4 === 0
                    ? count - 1
                    : count
              const value = Math.round((passes / units.length) * 100)
              const missing = passes < 5 ? 1 : 0
              return {
                ...target,
                status: status(value),
                score: value,
                source:
                  settings.config.primary_source === 'global_thresholds'
                    ? 'global_thresholds'
                    : i % 2
                      ? 'playbook_cluster'
                      : 'playbook_guild',
                coach_highlight: false,
                details: {
                  passing: passes,
                  missing,
                  failing: 6 - passes - missing,
                  percentage: value,
                  score: passes,
                  maxScore: 6,
                  details: units.map((heroName, j) => ({
                    heroName,
                    passes: j < passes,
                    reason:
                      j < passes
                        ? undefined
                        : j === 5 && missing
                          ? 'Unit not in roster'
                          : j === 5
                            ? 'Machine ability below 40'
                            : j === 4
                              ? 'Passive < 40'
                              : 'Below Diamond I'
                  }))
                }
              }
            })
      const score = scores.length
        ? Math.round(scores.reduce((s, t) => s + t.score, 0) / scores.length)
        : null
      return {
        player_id: 'example-player-' + index,
        display_name: name,
        has_api_key: count !== -2,
        has_roster: measured,
        roster_count: measured ? 52 + index * 7 : 0,
        machine_count: measured ? 6 : 0,
        overall_score: score,
        status:
          score === null
            ? none
              ? 'no-requirements'
              : 'no-roster'
            : status(score),
        performance_vs_guild_avg:
          index === 0 ? 0 : index === 2 ? null : index * 3 - 6,
        target_scores: scores
      }
    })
  return (
    scene: string,
    url: URL,
    init: RequestInit | undefined,
    attempt: number
  ) => {
    if (url.pathname.endsWith('/member-gaps')) {
      if (init?.method && init.method !== 'GET')
        throw new Error('Only score reads expected')
      if (scene === 'member-error' && attempt === 1)
        return Response.json({ error: 'Unavailable' }, { status: 503 })
      if (scene === 'member-denied')
        return Response.json({ error: 'Denied' }, { status: 403 })
      const none = scene === 'member-no-targets'
      return Response.json({
        guild_code: 'EXAMPLE',
        season: url.searchParams.get('season') || '112',
        targets_analyzed: none ? [] : targets,
        targets_label: 'Boss targets',
        coach_mode: false,
        members: scene === 'member-empty' ? [] : roster(none),
        active_source: none ? null : settings.config.primary_source,
        benchmark_stage:
          settings.config.primary_source === 'global_thresholds'
            ? settings.config.strength_target_rarity_set
            : null,
        tiers: {
          optimal: settings.config.tier_optimal_pct,
          strong: settings.config.tier_strong_pct,
          suitable: settings.config.tier_suitable_pct
        }
      })
    }
    if (!url.pathname.endsWith('/scoring-config'))
      throw new Error('Unexpected scoring request')
    if (scene === 'member-config-error' && attempt === 1)
      return Response.json({ error: 'Unavailable' }, { status: 503 })
    if (init?.method === 'PUT') {
      if (scene === 'member-read-only') throw new Error('Unexpected update')
      const { expected_updated_at, ...config } = JSON.parse(String(init.body))
      writes++
      performance.mark('member-example:save')
      if (scene === 'member-conflict' && writes === 1) {
        settings = {
          ...settings,
          updated_at: '2026-03-01T02:00:00.000Z',
          config: { ...settings.config, tier_suitable_pct: 57 }
        }
      }
      if (expected_updated_at !== settings.updated_at)
        return Response.json({ error: 'Conflict' }, { status: 409 })
      if (scene === 'member-save-error' && writes === 1)
        return Response.json({ error: 'Unavailable' }, { status: 503 })
      settings = {
        ...settings,
        updated_at: '2026-03-01T03:00:00.000Z',
        configured_stage: config.strength_target_rarity_set,
        config: {
          ...config,
          strength_target_rarity_set:
            config.strength_target_rarity_set || settings.default_rarity_set
        }
      }
    }
    return Response.json({
      ...settings,
      can_edit: scene !== 'member-read-only'
    })
  }
}
