import { personalTeamTable } from './personal-lineups'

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

export function combinationsApi() {
  let failed = false
  return async (url: URL) => {
    const scene = combinationsScene()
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
