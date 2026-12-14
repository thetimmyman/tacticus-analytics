import type { TrendDirection } from './boss-performance-tooltips'

export function changeDirection(
  current: number | undefined,
  previous: number | undefined,
  lowerIsBetter = false
): TrendDirection {
  if (current == null || previous == null) return 'unavailable'
  const diff = current - previous
  if (diff === 0 || Math.abs(diff) < previous * 0.05) return 'stable'
  return diff > 0 !== lowerIsBetter ? 'improving' : 'declining'
}

interface TargetLap {
  name: string
  loop: number
  avgDamage: number
  maxDamage: number
  totalDamage: number
  tokenCount: number
}
type Reading = { name: string; damage: number; efficiency: number }

export function compareLaps(
  rows: TargetLap[],
  displayLap: (loop: number) => number
) {
  const groups = new Map<number, TargetLap[]>()
  for (const row of rows) {
    const items = groups.get(row.loop) ?? []
    items.push(row)
    groups.set(row.loop, items)
  }
  const laps = [...groups]
    .sort(([a], [b]) => a - b)
    .map(([loopIndex, items]) => {
      const problemBossesList: Reading[] = [],
        performingWellList: Reading[] = []
      let damage = 0,
        tokens = 0
      for (const item of items) {
        damage += item.totalDamage
        tokens += item.tokenCount
        if (!item.maxDamage) continue
        const efficiency = (100 * item.avgDamage) / item.maxDamage
        const reading = { name: item.name, damage: item.avgDamage, efficiency }
        if (efficiency < 60) problemBossesList.push(reading)
        if (efficiency >= 80) performingWellList.push(reading)
      }
      return {
        loopIndex,
        lap: displayLap(loopIndex),
        problemBossesList,
        performingWellList,
        problemCount: problemBossesList.length,
        performingWellCount: performingWellList.length,
        avgTokensPerBoss: tokens / items.length,
        damagePerToken: tokens ? damage / tokens : 0
      }
    })
  return laps.map((lap, index) => {
    const previous = laps[index - 1]
    return {
      ...lap,
      trends: {
        problemCount: changeDirection(
          lap.problemCount,
          previous?.problemCount,
          true
        ),
        performingWellCount: changeDirection(
          lap.performingWellCount,
          previous?.performingWellCount
        ),
        avgTokensPerBoss: changeDirection(
          lap.avgTokensPerBoss,
          previous?.avgTokensPerBoss,
          true
        ),
        damagePerToken: changeDirection(
          lap.damagePerToken,
          previous?.damagePerToken
        )
      }
    }
  })
}
export type LoopMetric = ReturnType<typeof compareLaps>[number]
