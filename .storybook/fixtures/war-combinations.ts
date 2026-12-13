import { personalRoster, personalTeamTable } from './personal-lineups'

const key = 'ui-war-combinations--'
export function combinationsScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith(key) ? id.slice(key.length) : ''
}
export const combinationsCatalog = () =>
  personalTeamTable('active', 'hero_mappings')

const names = [
  'ultraInceptorSgt',
  'ultraCalgar',
  'spaceBlackmane',
  'eldarAutarch',
  'tauCrisis',
  'eldarFarseer',
  'eldarMauganRa',
  'eldarJainZar',
  'orksBigMek',
  'orksRuntherd',
  'necroDestroyer',
  'ultraTigurius'
]
const filters = {
  seasons: [34, 33, 32, 31, 30, 29],
  battlefieldLevels: [1, 2, 3, 4, 5]
}

function groups(size: number) {
  const rows: string[][] = []
  for (let bits = 1; bits < 1 << names.length; bits++) {
    const units = names.filter((_, i) => (bits >> i) & 1)
    if (units.length === size) rows.push(units)
  }
  return rows
}
const setBySize = new Map(
  [2, 3, 5].map((size) => [size, groups(size)] as const)
)

export function combinationRows(url: URL, scene: string) {
  const p = url.searchParams
  const defense = p.get('side') === 'defense'
  const min = Number(p.get('min_uses') || 1)
  const limit = Number(p.get('limit') || 100)
  const kind = url.pathname.split('/').pop()
  const core = kind === 'cores'
  const size = core ? Number(p.get('core_size') || 3) : 5
  const units = setBySize.get(size) ?? []
  const empty =
    scene === 'empty' ||
    scene === 'no-heroes' ||
    p.get('battlefield_levels') === '1'
  const length = empty
    ? 0
    : scene === 'single'
      ? 1
      : scene === 'capped'
        ? Math.min(units.length, limit)
        : p.has('seasons')
          ? 7
          : p.has('battlefield_levels')
            ? 4
            : 29
  const rows = Array.from({ length }, (_, i) => {
    const record = units[(i * 19) % units.length]!
    const uses = length > 30 ? length + 6 - i : i === 28 ? 1 : (29 - i) * 4 + 1
    const wins =
      i === 0
        ? uses - 9
        : i === 1
          ? uses - 15
          : i === 2
            ? uses - 16
            : i === 5
              ? 0
              : Math.floor(uses * ((defense ? 0.33 : 0.74) - (i % 6) / 20))
    const win_rate = Number(((wins * 100) / uses).toFixed(1))
    const ids =
      scene === 'unknown' && i === 0
        ? ['ExampleHeroWithAVeryLongUnavailableName', ...record.slice(1)]
        : record
    return { uses, wins, win_rate, ids }
  }).filter((row) => row.uses >= min)

  if (kind === 'performance')
    return {
      heroes: empty
        ? []
        : names.map((hero_key, i) => {
            const uses = 60 - 4 * i
            const wins = Math.ceil((i % 3 === 0 ? 0.5 : 0.7) * uses)
            return {
              hero_key,
              uses,
              wins,
              losses: uses - wins,
              win_rate: Number(((wins * 100) / uses).toFixed(1)),
              avg_score: i === 1 ? null : i === 2 ? 0 : 825.5 - i * 14,
              avg_kills: i === 1 ? 0 : i === 2 ? null : 2.2
            }
          })
    }
  if (core)
    return {
      filters,
      cores: rows.map(({ uses, wins, win_rate, ids }, i) => ({
        core_id: 'example-core-' + i,
        core_heroes: ids,
        core_size: size,
        total_uses: uses,
        wins,
        win_rate,
        flex_options:
          i === 2
            ? []
            : names
                .filter((hero) => !ids.includes(hero))
                .slice(0, 5)
                .map((heroKey, n) => {
                  const seen = Math.max(1, Math.floor(uses * (0.5 - 0.1 * n)))
                  return {
                    heroKey,
                    uses: String(seen),
                    frequency: String(Number(((seen * 100) / uses).toFixed(1))),
                    winRate: String(win_rate)
                  }
                })
      }))
    }
  return {
    filters,
    lineups: rows.map(({ uses, wins, win_rate, ids }, i) => ({
      lineup_id: 'example-formation-' + i,
      units_json: ids.map((heroKey) => ({ heroKey })),
      uses,
      wins,
      losses: uses - wins,
      win_rate,
      avg_score: i === 1 ? null : i === 2 ? 0 : 725.4
    }))
  }
}

export const analyzerKeys = names.slice(0, 5)
export function exampleAnalysis(scene: string, variant = false) {
  if (variant)
    return {
      analysis: {
        totalUsed: 8,
        wins: 6,
        losses: 2,
        winRate: 75,
        avgScore: 804.5,
        zoneBreakdown: [
          { zoneType: 'Headquarters', uses: 5, winRate: 60 },
          { zoneType: 'ComsStation', uses: 3, winRate: 100 }
        ],
        debuffBreakdown: [
          { debuffLevel: '0', uses: 6, winRate: 66.7 },
          { debuffLevel: '1', uses: 2, winRate: 100 }
        ],
        matchups: [
          { defenderTeam: names.slice(5, 10).join(','), uses: 5, winRate: 80 },
          { defenderTeam: names.slice(7, 12).join(','), uses: 3, winRate: 66.7 }
        ]
      }
    }
  const empty = scene === 'analyzer-empty'
  const missing = scene === 'analyzer-partial'
  return {
    analysis: empty
      ? {
          totalUsed: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          avgScore: 0,
          zoneBreakdown: [],
          debuffBreakdown: [],
          matchups: []
        }
      : missing
        ? {
            totalUsed: 1,
            wins: 0,
            losses: 0,
            winRate: 0,
            avgScore: null,
            zoneBreakdown: [{ zoneType: null, uses: 1, winRate: 0 }],
            debuffBreakdown: [{ debuffLevel: null, uses: 1, winRate: 0 }],
            matchups: []
          }
        : {
            totalUsed: 28,
            wins: 19,
            losses: 9,
            winRate: 67.9,
            avgScore: 727.1,
            zoneBreakdown: [
              { zoneType: 'ComsStation', uses: 12, winRate: 75 },
              { zoneType: 'Headquarters', uses: 8, winRate: 50 },
              { zoneType: 'MedicaeStation', uses: 6, winRate: 100 },
              { zoneType: 'Frontline', uses: 2, winRate: 0 }
            ],
            debuffBreakdown: [
              { debuffLevel: '0', uses: 15, winRate: 60 },
              { debuffLevel: '1', uses: 8, winRate: 75 },
              { debuffLevel: '2', uses: 5, winRate: 80 }
            ],
            matchups: [
              {
                defenderTeam: names.slice(5, 10).join(','),
                uses: 8,
                winRate: 75
              },
              {
                defenderTeam: names.slice(7, 12).join(','),
                uses: 6,
                winRate: 50
              },
              {
                defenderTeam: names.slice(0, 5).join(','),
                uses: 5,
                winRate: 80
              },
              {
                defenderTeam: names.slice(2, 6).join(','),
                uses: 4,
                winRate: 75
              },
              {
                defenderTeam: names.slice(4, 9).join(','),
                uses: 2,
                winRate: 100
              },
              { defenderTeam: names.slice(6, 7).join(','), uses: 1, winRate: 0 }
            ]
          }
  }
}

export function combinationsApi() {
  let failed = false
  return async (url: URL, init?: RequestInit) => {
    const scene = combinationsScene()
    if (url.pathname === '/api/wars/analytics/team') {
      if (scene === 'analyzer-pending')
        await new Promise((resolve) => setTimeout(resolve, 4000))
      if (scene === 'analyzer-retry' && !failed) {
        failed = true
        return new Response(null, { status: 503 })
      }
      const keys =
        typeof init?.body === 'string' ? JSON.parse(init.body).heroKeys : []
      return Response.json(
        exampleAnalysis(scene, keys?.includes('eldarFarseer'))
      )
    }
    if (url.pathname === '/api/player/roster')
      return personalRoster(
        scene === 'analyzer-offline'
          ? 'roster-error'
          : scene === 'analyzer-catalog'
            ? 'no-roster'
            : scene
      )
    if (
      scene === 'pending' ||
      scene === 'core-pending' ||
      scene === 'heroes-pending'
    )
      await new Promise((resolve) => setTimeout(resolve, 4600))
    if (
      (scene === 'retry' ||
        scene === 'core-retry' ||
        scene === 'heroes-retry') &&
      !failed
    ) {
      failed = true
      return new Response(null, { status: 503 })
    }
    return Response.json(combinationRows(url, scene))
  }
}
