import type { BossRecommendation } from '@/app/(dashboard)/meta-atlas/types'
import { exampleTeam } from './officer-review'

const unavailable = () =>
  Response.json({ error: 'Unavailable' }, { status: 503 })
const heroes = exampleTeam.map((entry, i) => ({
  id: 'unit-' + i,
  name: entry.display_name,
  rank: 9 + i,
  progressionIndex: 12,
  xpLevel: 50,
  stars: 4,
  abilities: [
    { id: 'active', level: 43 - i },
    { id: 'passive', level: 39 + i }
  ]
}))
const units = [
  ...heroes,
  {
    id: 'tyranBiovore',
    name: 'Biovore',
    rank: 11,
    progressionIndex: 11,
    xpLevel: 45,
    stars: 3,
    category: 'mow',
    abilities: [
      { id: 'active', level: 40 },
      { id: 'passive', level: 41 }
    ]
  }
]
const used = 'Calgar, Ragnar, Aethana, Revas, Eldryon + Biovore'
const roster = 'Bellator, Ragnar, Aethana, Revas, Eldryon + Biovore'
const target = 'Bellator, Calgar, Aethana, Revas, Eldryon + Biovore'
const history = (season: string) =>
  (season === '112'
    ? [
        ['Magnus', 'M3', 1],
        ['Mortarion', 'M1', 0],
        ['Ghazghkull', 'L1', 0]
      ]
    : [['AvatarOfKhaine', season === '111' ? 'L2' : 'L1', 1]]
  ).map(([boss_type, rarity_set, encounter_index]) => ({
    boss_type,
    rarity_set,
    encounter_index,
    current_team: used,
    current_team_hash: 'used',
    season
  }))

function examplePlan(fight: BossRecommendation, hasHistory: boolean) {
  const value = fight.damage_p90
  const base = {
    id: 'used',
    composition: used,
    damage_p90: value - 164000,
    meta_team: 'Admech'
  }
  const available = {
    id: 'available',
    composition: roster,
    damage_p90: value - 93000,
    meta_team: 'Admech'
  }
  const goal = {
    id: 'goal',
    composition: target,
    damage_p90: value,
    meta_team: 'Admech'
  }
  const swaps = [
    {
      from_team: used,
      to_team: roster,
      swapped_out: 'Calgar',
      swapped_in: 'Bellator',
      damage_gain: 71000,
      next_node_id: 'available',
      new_damage_p90: available.damage_p90
    },
    {
      from_team: roster,
      to_team: target,
      swapped_out: 'Ragnar',
      swapped_in: 'Calgar',
      damage_gain: 93000,
      next_node_id: 'goal',
      new_damage_p90: value
    }
  ].map((swap, i) => ({
    ...swap,
    step_index: i + 1,
    damage_increase: swap.damage_gain,
    percent_increase:
      (100 * swap.damage_gain) / (swap.new_damage_p90 - swap.damage_gain),
    meta_team: 'Admech',
    swap_in: swap.swapped_in,
    swap_out: swap.swapped_out,
    strength_state: i ? 'Weak' : 'Suitable',
    ownership_state: 'Owned',
    is_owned: true
  }))
  return {
    current_team: hasHistory ? used : null,
    current_team_info: hasHistory ? base : null,
    best_buildable_team: roster,
    best_buildable_info: available,
    best_buildable_is_suitable: true,
    target_team: target,
    target_team_info: goal,
    is_optimal: false,
    history_equals_roster: false,
    is_optimal_from_history: false,
    is_optimal_from_roster: false,
    upgrade_path: swaps,
    upgrade_path_from_history: hasHistory ? swaps : [],
    upgrade_path_from_roster: swaps,
    total_damage_increase: 164000,
    total_damage_increase_from_history: 164000,
    total_damage_increase_from_roster: 93000,
    meta_team_progressions: [
      {
        meta_team: 'Admech',
        target_team: goal,
        lowest_buildable_team: base,
        best_buildable_team: available,
        upgrade_path: swaps,
        total_damage_increase: 93000,
        worst_state: 'Weak',
        is_buildable: true
      },
      {
        meta_team: 'Other',
        target_team: { ...available, meta_team: 'Other' },
        lowest_buildable_team: available,
        best_buildable_team: available,
        upgrade_path: [],
        total_damage_increase: 0,
        worst_state: 'Strong',
        is_buildable: true
      },
      {
        meta_team: 'Double Howl',
        target_team: {
          ...goal,
          id: 'second',
          composition: 'Ragnar, Aethana, Eldryon, Aun’shi, Revas + Biovore',
          meta_team: 'Double Howl'
        },
        lowest_buildable_team: null,
        best_buildable_team: null,
        upgrade_path: [],
        total_damage_increase: 0,
        worst_state: 'Locked',
        is_buildable: false
      }
    ]
  }
}

export function examplePlans(
  scene: string,
  attempt: number,
  result: { boss_type: string; recommendations: BossRecommendation[] },
  teams?: Record<string, { rarity_set: string; encounter_index: number }>
) {
  const progressions: Record<string, ReturnType<typeof examplePlan>> = {}
  const historyTeam = teams?.[result.boss_type]
  const unavailable_progressions: string[] = []
  for (const row of result.recommendations) {
    const key = row.rarity_set + '|' + row.encounter_index
    if (progressions[key] || scene === 'no-plan') continue
    if (scene === 'partial-plan' && attempt === 1 && key === 'M3|1') {
      if (!unavailable_progressions.includes(key))
        unavailable_progressions.push(key)
      continue
    }
    progressions[key] = examplePlan(
      row,
      historyTeam?.rarity_set === row.rarity_set &&
        historyTeam?.encounter_index === row.encounter_index
    )
  }
  return { ...result, progressions, unavailable_progressions }
}

export async function teamExamples(
  scene: string,
  url: URL,
  init: RequestInit | undefined,
  attempt: number
) {
  const path = url.pathname
  if (path === '/api/player/roster') {
    if (scene === 'retry-roster' && attempt <= 2) return unavailable()
    return Response.json({
      units:
        scene === 'no-roster'
          ? []
          : scene === 'no-abilities'
            ? units.map((u) => ({ ...u, abilities: [] }))
            : units
    })
  }
  if (path === '/api/meta/player-current-teams') {
    if (scene === 'retry-history' && attempt === 1) return unavailable()
    if (scene === 'slow-history' && attempt === 1)
      await new Promise((resolve) => setTimeout(resolve, 1800))
    const season = url.searchParams.get('season') ?? '112'
    return Response.json({
      season,
      current_teams: scene === 'no-history' ? [] : history(season)
    })
  }
  if (path === '/api/meta/roster-roi') {
    if (scene === 'retry-priorities' && attempt === 1) return unavailable()
    const { season } = JSON.parse(String(init?.body)) as { season: string }
    const bosses = history(season).map((team) => team.boss_type)
    return Response.json({
      season,
      results: heroes.map((unit, i) => {
        const fights = bosses.slice(
          0,
          Math.max(1, bosses.length - Math.floor(i / 2))
        )
        return {
          hero_name: unit.name,
          unlock_count: fights.length,
          bosses: fights,
          total_damage_gain: 282000 - 37210 * i,
          investment_state: i === 2 ? 'Locked' : 'Weak'
        }
      })
    })
  }
  if (path === '/api/meta/team-floor') {
    if (scene === 'slow-floor' && attempt === 1)
      await new Promise((resolve) => setTimeout(resolve, 1800))
    if (scene === 'retry-floor' && attempt === 1)
      return Response.json({ units: [], unavailable: true })
    if (scene === 'offline-floor' && attempt === 1) return unavailable()
    return Response.json({
      ...JSON.parse(String(init?.body)),
      sample_hits: 124,
      sample_players: 21,
      p90_damage: 543210,
      units:
        scene === 'missing-floor'
          ? []
          : units.map((u) => ({
              unit_id: u.id,
              min_rank_index: 12,
              min_rank_name: 'Gold I',
              min_stars: 3
            }))
    })
  }
  if (path === '/api/meta/strength-overrides/batch') {
    const { requests } = JSON.parse(String(init?.body)) as {
      requests: { bossType: string; metaTeam: string }[]
    }
    return Response.json({
      results: Object.fromEntries(
        requests.map(({ bossType, metaTeam }) => [
          bossType + ':' + metaTeam,
          null
        ])
      )
    })
  }
  if (path === '/api/meta/strength-overrides')
    return Response.json({ overrides: null })
  return Response.json({})
}
