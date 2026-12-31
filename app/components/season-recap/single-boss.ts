import { MIN_RECAP_BATTLES, recapScores } from './recap-scores'
import {
  ladderOrdinal,
  levelCodeFrom
} from '@/app/lib/boss-assignments/loop-window'
import {
  applyQualifyingSweepException,
  isSweepRow
} from '@/app/lib/calculations/utils/sweep-helpers'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  byPerformance,
  median,
  memberGroups,
  topSquad,
  type RaidHit
} from './raid-hits'
import { versus } from './board'

type Loop = { number: number; complete: boolean }

const damage = (hits: RaidHit[]) =>
  hits.reduce((n, h) => n + (h.damageDealt ?? 0), 0)
const best = (hits: RaidHit[]) =>
  hits.reduce<number | null>(
    (high, h) =>
      h.damageDealt == null ? high : Math.max(high ?? 0, h.damageDealt),
    null
  )
function identity(hits: RaidHit[], id: number) {
  const assetName = hits.find((h) => h.Name)?.Name ?? ''
  const name = assetName
    ? getBossDisplayName(assetName)
    : id
      ? 'Side ' + id
      : 'Boss'
  return { assetName, name }
}

// Match the season performance query's positive-damage gate. Keep every
// battle in the token totals and reintroduce qualifying finishes per player.
function baselineHit(hit: RaidHit) {
  return (hit.damageDealt ?? 0) > 0 && !isSweepRow(hit)
}

function performance(hits: RaidHit[]) {
  const baseline = hits.filter(baselineHit)
  const avg = baseline.length ? damage(baseline) / baseline.length : null
  const players = memberGroups(hits)
    .map(({ name, tokens, damage: total, rows }) => {
      const eligible = rows.filter(baselineHit)
      const sweeps = rows.filter(isSweepRow).map((h) => h.damageDealt ?? 0)
      const sum = damage(eligible)
      const { adjustedDamage, adjustedCount } = applyQualifyingSweepException(
        sum,
        eligible.length,
        sweeps,
        avg ?? 0,
        eligible.length ? sum / eligible.length : undefined
      )
      const average = adjustedCount ? adjustedDamage / adjustedCount : null
      return {
        name,
        tokens,
        damage: total,
        scored: adjustedCount,
        average,
        best: best(rows),
        relative: average != null && avg != null ? versus(average, avg) : null
      }
    })
    .sort(byPerformance)
  return { players, avg }
}

function targets(rows: RaidHit[]) {
  const groups = new Map<number, RaidHit[]>()
  for (const row of rows) {
    const group = groups.get(row.encounterId)
    if (group) group.push(row)
    else groups.set(row.encounterId, [row])
  }
  return new Map([...groups].sort(([a], [b]) => a - b))
}

export function seasonEncounters(
  battles: RaidHit[],
  loops: Loop[],
  levels: readonly string[],
  squadCache?: Map<string, string>
) {
  // Unindexed hits belong to the season even when no pass includes them.
  const byLevel = new Map<string, RaidHit[]>()
  let hasSquadData = false
  for (const hit of battles) {
    const level = levelCodeFrom(hit.rarity, hit.set)
    if (!level) continue
    hasSquadData ||= Boolean(hit.heroDetails)
    const group = byLevel.get(level) ?? []
    group.push(hit)
    byLevel.set(level, group)
  }
  const ordered = [...byLevel]
    .sort(([a], [b]) => (ladderOrdinal(b) ?? 0) - (ladderOrdinal(a) ?? 0))
    .map(([level, hits]) => {
      const laps = new Map<number, RaidHit[]>()
      if (levels.includes(level)) {
        for (const hit of hits) {
          if (hit.loopIndex == null) continue
          const lap = laps.get(hit.loopIndex)
          if (lap) lap.push(hit)
          else laps.set(hit.loopIndex, [hit])
        }
      }
      const passes = loops.flatMap((loop) => {
        const rows = laps.get(loop.number - 1)
        return rows ? [{ ...loop, groups: targets(rows) }] : []
      })
      return { level, hits, groups: targets(hits), passes }
    })
  const scores =
    battles.length >= MIN_RECAP_BATTLES
      ? recapScores(
          ordered.flatMap(({ groups, passes }) => [
            ...groups.values(),
            ...passes.flatMap((pass) => [...pass.groups.values()])
          ]),
          squadCache,
          hasSquadData
        )
      : null
  function targetStats(id: number, groups: Map<number, RaidHit[]>) {
    const hits = groups.get(id)!
    const score = scores?.get(hits)
    const sides =
      id === 0
        ? [...groups]
            .filter(([side]) => side !== 0)
            .map(([side, rows]) => ({
              name: identity(rows, side).name,
              tokens: rows.length
            }))
        : []
    return {
      tokens: hits.length,
      damage: score?.damage ?? damage(hits),
      best: score ? score.best : best(hits),
      sides,
      ...(score?.team ?? topSquad(hits, squadCache)),
      ...(score?.performance ?? { median: median(hits), ...performance(hits) })
    }
  }
  const sets = ordered.map(({ level, hits, groups }) => {
    const bosses = groups.get(0) ?? []
    const score = scores?.get(bosses)
    const sides = [...groups]
      .filter(([id]) => id !== 0)
      .map(([id, rows]) => ({
        name: identity(rows, id).name,
        tokens: rows.length,
        median: scores ? scores.get(rows)!.performance.median : median(rows)
      }))
    return {
      level,
      ...identity(bosses, 0),
      main: bosses.length,
      side: hits.length - bosses.length,
      damage: scores
        ? [...groups.values()].reduce(
            (n, rows) => n + scores.get(rows)!.damage,
            0
          )
        : damage(hits),
      median: score ? score.performance.median : median(bosses),
      best: score ? score.best : best(bosses),
      sides,
      ...(score?.team ?? topSquad(bosses, squadCache))
    }
  })
  const bosses = ordered.flatMap(({ level, groups, passes }) =>
    [...groups].map(([id, rows]) => ({
      key: level + ':' + id,
      level,
      id,
      ...identity(rows, id),
      season: targetStats(id, groups),
      loops: passes.flatMap((pass) =>
        pass.groups.has(id)
          ? [
              {
                number: pass.number,
                complete: pass.complete,
                stats: targetStats(id, pass.groups)
              }
            ]
          : []
      )
    }))
  )
  return { sets, bosses }
}

export type BossReport = ReturnType<typeof seasonEncounters>['bosses'][number]
