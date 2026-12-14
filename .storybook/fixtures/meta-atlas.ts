import type {
  MetaFilters,
  BossRecommendation
} from '@/app/(dashboard)/meta-atlas/types'
import { examplePlans, teamExamples } from './team-ideas'
import { benchmarkExample } from './player-benchmarks'
import { exampleTeam } from './officer-review'

const encounters = [
  ['Magnus', 'Magnus the Red', 'Abraxas', 'Thaumachus'],
  ['Mortarion', 'Mortarion', 'Typhus', 'Rotbone'],
  ['Ghazghkull', 'Ghazghkull', 'Gulgortz', 'Snotflogga'],
  ['AvatarOfKhaine', 'Avatar of Khaine', 'Jain Zar', 'Maugan Ra']
] as const
const archetypes = [
  'Admech',
  'Double Howl',
  "Neuro / Z'Kar",
  'Other',
  'Orkz',
  'Abaddon',
  'Helbrecht',
  'Lavstodes'
]

const filters: MetaFilters = {
  seasons: ['112', '111', '109'],
  current_season: '112',
  previous_season: '111',
  season_number: 112,
  bosses: encounters.map((row) => row[0]),
  current_season_bosses: encounters
    .slice(0, 3)
    .map(([boss_type, boss_name]) => ({ boss_type, boss_name })),
  meta_teams: archetypes,
  rarity_sets: ['L1', 'L2', 'M1', 'M2', 'M3'],
  rarity_sets_by_season: {
    '112': ['L1', 'M1', 'M3'],
    '111': ['L1', 'L2'],
    '109': ['L1']
  }
}

function resultsFor(boss: string, season: string, scene: string) {
  const [boss_type, boss_name, prime1, prime2] =
    encounters.find(([name]) => name === boss) ?? encounters[0]
  const stages: Record<string, string[]> =
    season === '112'
      ? { Magnus: ['M3', 'L1'], Mortarion: ['M1'], Ghazghkull: ['L1'] }
      : season === '111'
        ? { AvatarOfKhaine: ['L2'], Ghazghkull: ['L1'] }
        : { AvatarOfKhaine: ['L1'] }
  const recommendations: BossRecommendation[] = []
  for (const stage of stages[boss_type] ?? []) {
    if (scene === 'empty') break
    const fights =
      boss_type === 'AvatarOfKhaine' && season === '111'
        ? [1]
        : boss_type === 'Ghazghkull'
          ? [0]
          : [0, 1, 2]
    for (const encounter_index of fights) {
      const count = encounter_index === 0 ? 20 : encounter_index === 1 ? 7 : 3
      for (let i = 0; i < count; i++) {
        const omit = (i + encounter_index) % exampleTeam.length
        const heroes = exampleTeam
          .filter((_, slot) => slot !== omit)
          .map((row) => row.display_name)
        const machine = [
          'Biovore',
          'Forgefiend',
          'Galatian',
          'Malleus Rocket Launcher'
        ][Math.floor(i / 6)]
        const damage_p90 =
          684771 -
          20644 * i -
          7679 * encounter_index +
          (stage === 'L1' ? 32000 : 0)
        const attack_count = i === 0 ? 142 : 12 + ((i * 7) % 83)
        recommendations.push({
          team_hash: `example-${boss_type}-${stage}-${encounter_index}-${i}`,
          team_composition: heroes.join(', ') + ' + ' + machine,
          meta_team:
            archetypes[(i + encounter_index) % archetypes.length] ?? null,
          sub_boss_name:
            encounter_index === 1
              ? prime1
              : encounter_index === 2
                ? prime2
                : null,
          encounter_index,
          rarity_set: stage,
          attack_count,
          damage_p90,
          damage_p75: damage_p90 - 42763,
          damage_max: damage_p90 + 98912,
          damage_avg: damage_p90 - 140058 + (i % 3) * 15365,
          season
        })
      }
    }
  }
  return { boss_type, boss_name, error: null, recommendations }
}

function trendComparison(scene: string, url: URL, attempt: number) {
  const current_season = url.searchParams.get('current_season') ?? '112'
  const previous_season = url.searchParams.get('previous_season') ?? '111'
  const stage = url.searchParams.get('rarity_set')
  const empty = scene === 'empty-trends'
  const trends = empty
    ? []
    : archetypes.map((meta_team, i) => {
        const previous_usage = i === 3 ? 0 : 120 + 35 * i
        const current_usage = i === 4 ? 0 : 180 + 49 * i
        const previous_avg_p90 = i === 3 || i === 6 ? 0 : 1000000 - i * 84500
        const current_avg_p90 =
          i === 4
            ? 0
            : i === 2
              ? previous_avg_p90
              : i === 0
                ? 930000
                : 1000000 - i * 73311 + (stage ? 56135 : 0)
        return {
          meta_team,
          current_season,
          previous_season,
          previous_usage,
          current_usage,
          previous_avg_p90,
          current_avg_p90,
          current_lineups: Math.floor(current_usage / 58),
          previous_lineups: Math.floor(previous_usage / 52),
          damage_delta: current_avg_p90 - previous_avg_p90,
          usage_delta: current_usage - previous_usage
        }
      })
  const off_meta_unavailable = scene === 'partial-trends' && attempt === 1
  const off_meta_gems =
    empty || off_meta_unavailable
      ? []
      : encounters
          .flatMap(([boss]) =>
            resultsFor(boss, current_season, scene)
              .recommendations.filter(
                (row) =>
                  row.attack_count >= 10 &&
                  row.attack_count < 50 &&
                  (!stage || row.rarity_set === stage)
              )
              .map((row) => ({
                ...row,
                boss_type: boss,
                efficiency_score:
                  row.damage_p90 / Math.log2(1 + row.attack_count)
              }))
          )
          .sort((a, b) => b.efficiency_score - a.efficiency_score)
          .slice(0, 15)
  return Response.json({
    current_season,
    previous_season,
    trends,
    off_meta_gems,
    off_meta_unavailable
  })
}

export async function atlasResponse(
  scene: string,
  url: URL,
  init: RequestInit | undefined,
  attempt: number
) {
  const path = url.pathname
  if (path === '/api/season/latest') return Response.json({ season: '112' })
  if (path === '/api/meta/performance-gaps') {
    const season = url.searchParams.get('season') ?? '112'
    return benchmarkExample(
      scene,
      url,
      attempt,
      encounters.map(([boss]) => resultsFor(boss, season, scene))
    )
  }
  if (path === '/api/meta/trends') {
    if (scene === 'retry-trends' && attempt === 1)
      return Response.json({ error: 'Unavailable' }, { status: 503 })
    if (scene === 'slow-trends' && attempt === 1)
      await new Promise((resolve) => setTimeout(resolve, 1700))
    return trendComparison(scene, url, attempt)
  }
  if (path === '/api/meta/filters') {
    if (scene === 'retry-seasons' && attempt === 1)
      return Response.json({ error: 'Unavailable' }, { status: 503 })
    if (scene === 'no-seasons')
      return Response.json({ ...filters, seasons: [], current_season: null })
    return Response.json(filters)
  }
  if (path === '/api/meta/boss-recommendations-batch') {
    const { season, boss_types, roster, current_teams } = JSON.parse(
      String(init?.body)
    ) as {
      season: string
      boss_types: string[]
      roster?: unknown[]
      current_teams?: Record<
        string,
        { rarity_set: string; encounter_index: number }
      >
    }
    if (scene === 'retry-teams' && attempt === 1)
      return Response.json({ error: 'Unavailable' }, { status: 503 })
    if (scene === 'loading' || (scene === 'slow' && season === '111'))
      await new Promise((resolve) => setTimeout(resolve, 1700))
    return Response.json({
      results: Object.fromEntries(
        boss_types.map((boss) => {
          const result = resultsFor(boss, season, scene)
          return [
            boss,
            roster?.length
              ? examplePlans(scene, attempt, result, current_teams)
              : result
          ]
        })
      )
    })
  }
  return teamExamples(scene, url, init, attempt)
}
