import type {
  TeamComposition,
  RecommendedTeam
} from '@tacticus/app-core/meta-analysis.types'
import { exampleTeam } from './officer-review'
const names = exampleTeam.map((hero) => hero.display_name)
const levels = [
  ['Mythic', 2, 'Magnus', 'Abraxas', 'Thaumachus'],
  ['Mythic', 1, 'Mortarion', 'Typhus', 'Rotbone'],
  ['Mythic', 0, 'AvatarOfKhaine', 'Jain Zar', 'Maugan Ra'],
  ['Legendary', 4, 'Szarekh', 'Anuphet', 'Makhotep'],
  ['Legendary', 0, 'Ghazghkull', 'Gulgortz', 'Snotflogga'],
  ['Epic', 3, 'Magnus', 'Abraxas', 'Thaumachus'],
  ['Rare', 1, 'Ghazghkull', 'Gulgortz', 'Snotflogga'],
  ['Uncommon', 3, 'Mortarion', 'Typhus', 'Rotbone'],
  ['Common', 0, 'Szarekh', 'Anuphet', 'Makhotep']
] as const
const categories = [
  'Mechanical',
  'Physical',
  'Psychic',
  'Summons',
  'Mixed',
  'Other'
]
function composition(
  season: string,
  rarity: string,
  set: number,
  index: number,
  unknown: boolean,
  encounter: number
): TeamComposition {
  const slot = (index + set + encounter) % 6
  const heroes = names.filter((_, i) => i !== slot)
  const average =
    497360 - (set + encounter) * 2608 - index * 6168 + (index % 2) * 18193
  const variation =
    unknown || index === 4 ? null : index === 5 ? 108 : 12 + 3 * (index % 18)
  const high = 699184 - (set + encounter) * 2940 - index * 7512
  const category = categories[slot] ?? 'Other'
  const machine = [
    'Biovore',
    'Galatian',
    'Forgefiend',
    'Malleus Rocket Launcher',
    'Tsonji',
    'Fragstorm',
    null
  ][Math.floor(index / 6)]
  return {
    season,
    rarity,
    set,
    compositionKey: 'lineup-' + index,
    compositionDisplay: heroes.join(' + '),
    category,
    categories: [category],
    heroNames: heroes,
    heroDetails: JSON.stringify(heroes.map((unitId) => ({ unitId }))),
    machineOfWarDetails: machine ? JSON.stringify({ unitId: machine }) : null,
    battlesCount: 12 + ((31 * index + 154) % 173),
    playerCount: 10 + (index % 4),
    guildCount: 5 + (index % 5),
    playerNames: [],
    guildCodes: [],
    maxDamage: high + 48012,
    minDamage: average - 120211,
    medianDamage: average,
    avgDamage: average,
    standardDeviation: variation ? (average * variation) / 100 : 0,
    coefficientOfVariation: variation ?? 0,
    stabilityScore: variation === null ? 0 : Math.max(0, 100 - variation),
    stabilityRank:
      variation === null
        ? 'Medium'
        : variation <= 30
          ? 'High'
          : variation <= 60
            ? 'Medium'
            : 'Low',
    observed: {
      p90: high,
      minimum: unknown ? null : average - 120211,
      variation,
      players: unknown ? null : 10 + (index % 4),
      guilds: unknown ? null : 5 + (index % 5)
    }
  }
}
export function exampleResponse(scene: string, url: URL, attempt: number) {
  const directory = url.pathname.endsWith('/boss-names')
  const picks = url.pathname.endsWith('/recommendations')
  const rarity = (url.searchParams.get('rarity') ?? '').split(',')
  const season = url.searchParams.get('season') ?? '112'
  const empty = scene === 'empty'
  const levelsInView = empty
    ? []
    : levels.filter(([name]) => rarity.includes(name))
  const names: Record<string, string> = {}
  const best: RecommendedTeam[] = []
  const unknown = scene === 'unknown'
  for (const [rank, set, ...enemies] of levelsInView) {
    enemies.forEach((bossName, encounterId) => {
      const key = rank + '-' + set + (encounterId ? '-side' + encounterId : '')
      names[key] = bossName
      best.push({
        rarity: rank,
        set,
        encounterId,
        levelString: rank.charAt(0) + (set + 1),
        bossName,
        rank: 1,
        composition: composition(season, rank, set, 0, unknown, encounterId)
      })
    })
  }
  if (directory) {
    if (scene === 'partial') return Response.json({}, { status: 503 })
    return Response.json(names, {
      headers: {
        'x-single-pass-stages':
          rarity.includes('Legendary') && !empty ? 'L1' : ''
      }
    })
  }
  const disabled = scene === 'disabled'
  const failed =
    (scene === 'retry' && attempt === 1) ||
    (scene === 'stale' && attempt > 1) ||
    (scene === 'lineup-error' && !picks && attempt === 1)
  const data =
    disabled || failed || empty
      ? []
      : picks
        ? best
        : Array.from({ length: 23 }, (_, i) =>
            composition(
              season,
              rarity[0] ?? 'Mythic',
              Number(url.searchParams.get('set')),
              i,
              unknown,
              Number(url.searchParams.get('encounterId'))
            )
          )
  return Response.json(
    { scope: 'global', data },
    {
      headers: {
        'x-meta-source': disabled
          ? 'fallback-disabled'
          : failed
            ? 'fallback-error'
            : 'meta-atlas-rpc'
      }
    }
  )
}
