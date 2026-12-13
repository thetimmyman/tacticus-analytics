import type {
  MetaFilters,
  BossRecommendation
} from '@/app/(dashboard)/meta-atlas/types'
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

export async function atlasResponse(
  scene: string,
  url: URL,
  init: RequestInit | undefined,
  attempt: number
) {
  const path = url.pathname
  if (path === '/api/meta/filters') {
    if (scene === 'retry-seasons' && attempt === 1)
      return Response.json({ error: 'Unavailable' }, { status: 503 })
    if (scene === 'no-seasons')
      return Response.json({ ...filters, seasons: [], current_season: null })
    return Response.json(filters)
  }
  if (path === '/api/meta/boss-recommendations-batch') {
    const { season, boss_types } = JSON.parse(String(init?.body)) as {
      season: string
      boss_types: string[]
    }
    if (scene === 'retry-teams' && attempt === 1)
      return Response.json({ error: 'Unavailable' }, { status: 503 })
    if (scene === 'loading' || (scene === 'slow' && season === '111'))
      await new Promise((resolve) => setTimeout(resolve, 1700))
    return Response.json({
      results: Object.fromEntries(
        boss_types.map((boss) => [boss, resultsFor(boss, season, scene)])
      )
    })
  }
  return Response.json({})
}
