import { TEST_SNAPSHOT } from '@/app/lib/war/meta-insights/meta-insights.fixture'
import type { MetaInsightsSnapshot } from '@/app/lib/war/meta-insights/meta-insights'
import type { TeamType } from '@/app/lib/war/meta-insights/team-type'
export const types: TeamType[] = [
  'GSC',
  'CRIMJ',
  'Mech',
  "T'au",
  'Death Guard',
  'Imperial summons',
  'Dark Angels',
  'Blood Angels',
  'Tyranids',
  'Terminators',
  'Kharn / Howl',
  'Orks',
  'Custodes',
  'Psy bomb',
  'Psykers',
  'Titus wall'
]

// Deliberately mix sparse, small and well-sampled pairs. Only synthetic counts.
export function reportSnapshot(scene: string): MetaInsightsSnapshot | null {
  if (scene === 'no-snapshot') return null
  if (scene === 'no-cells')
    return {
      ...TEST_SNAPSHOT,
      seasons: [],
      battles: 0,
      matchups: {},
      levelHolds: {}
    }
  const matchups: MetaInsightsSnapshot['matchups'] = {}
  const levelHolds: MetaInsightsSnapshot['levelHolds'] = {}
  let battles = 0
  const names = scene === 'sparse-grid' ? types.slice(0, 3) : types
  names.forEach((attack, i) => {
    const row: Record<string, [number, number]> = {}
    const levels: Record<string, [number, number]> = {}
    names.forEach((defense, j) => {
      if ((i * 2 + j) % 11 === 7 || (j === 1 && i === 2)) return
      const count =
        i === 3 && j === 0
          ? 78
          : j === 0
            ? 2400 - i * 15
            : 85 + ((i * 17 + j * 107) % 700)
      const wins =
        i === 0 && j === 1
          ? 0
          : Math.round((count * (58 + ((i * 11 + j * 7) % 40))) / 100)
      row[defense] = [wins, count]
      battles += count
    })
    for (let level = 1; level <= 5; ++level) {
      if ((i + level) % 6 === 5) continue
      const count = 120 + i * 17 + level * 90
      levels[String(level)] = [
        Math.round(
          count *
            (i === 0 && level === 1 ? 0 : (54 - level * 7 + (i % 7)) / 100)
        ),
        count
      ]
    }
    matchups[attack] = row
    levelHolds[attack] = levels
  })
  return {
    ...TEST_SNAPSHOT,
    version: 2,
    seasons: [23, 24, 25, 26],
    matchups,
    levelHolds,
    battles
  }
}
