import {
  levelCodeFrom,
  ladderOrdinal,
  filterToLoopWindow,
  toLoopObservations
} from '@/app/lib/boss-assignments/loop-window'
import { parseHeroDetails } from '@/app/lib/utils/battle-log-helpers'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { memberName } from './labels'
import type { Database } from '@tacticus/app-core/types'

export type RaidHit = Pick<
  Database['public']['Tables']['EOT_GR_data']['Row'],
  | 'userId'
  | 'displayName'
  | 'damageType'
  | 'damageDealt'
  | 'rarity'
  | 'set'
  | 'encounterId'
  | 'Name'
  | 'loopIndex'
  | 'remainingHp'
  | 'startedOn'
  | 'completedOn'
  | 'heroDetails'
>

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

const battle = (hit: RaidHit) => hit.damageType === 'Battle'
const main = (hit: RaidHit) => hit.encounterId === 0

function median(hits: RaidHit[]) {
  const values = hits
    .filter(battle)
    .flatMap((hit) => (hit.damageDealt === null ? [] : [hit.damageDealt]))
    .sort((a, b) => a - b)
  if (!values.length) return null
  const mid = Math.floor(values.length / 2)
  return (values[mid]! + values[Math.floor((values.length - 1) / 2)]!) / 2
}

function elapsed(hits: RaidHit[]) {
  const starts = hits.map((h) => Date.parse(h.startedOn ?? ''))
  const ends = hits.map((h) => Date.parse(h.completedOn ?? ''))
  const duration = Math.max(...ends) - Math.min(...starts)
  return Number.isFinite(duration) && duration >= 0 ? duration / 60000 : null
}

function encounter(hits: RaidHit[], cleared: boolean) {
  const tokens = hits.filter(battle)
  const bosses = tokens.filter(main)
  const sideIds = [
    ...new Set(tokens.filter((h) => !main(h)).map((h) => h.encounterId))
  ].sort((a, b) => a - b)
  const sides = sideIds.map((id) => {
    const fights = tokens.filter((h) => h.encounterId === id)
    return {
      name: fights.find((h) => h.Name)?.Name || 'Side ' + id,
      tokens: fights.length,
      median: median(fights)
    }
  })
  const teams = new Map<string, number>()
  for (const h of bosses) {
    const heroes = parseHeroDetails(h.heroDetails)
      .filter((id) => /^[a-z0-9_-]+$/i.test(id))
      .slice(0, 5)
    if (!heroes.length) continue
    const key = heroes.join(',')
    teams.set(key, (teams.get(key) ?? 0) + 1)
  }
  const mostPlayed = [...teams].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  )[0]
  return {
    main: bosses.length,
    side: tokens.length - bosses.length,
    sides,
    median: median(bosses),
    minutes: cleared ? elapsed(hits) : null,
    squad: mostPlayed?.[0].split(',') ?? [],
    usage: mostPlayed ? Math.round((mostPlayed[1] * 100) / bosses.length) : null
  }
}

function observedLevels(hits: readonly RaidHit[]) {
  const stages = toLoopObservations(hits).filter((row) =>
    /^[LM]/.test(row.level)
  )
  return filterToLoopWindow(stages, (stage) => stage.level, stages)
    .map((stage) => stage.level)
    .sort((a, b) => ladderOrdinal(a)! - ladderOrdinal(b)!)
}

interface Comparison {
  playerId?: string
  total_battles: number
  avg_vs_guild: number | null
}

function memberTotals(battles: RaidHit[], comparisons: readonly Comparison[]) {
  const byId = new Map(comparisons.map((row) => [row.playerId, row]))
  const members = new Map<string, RaidHit[]>()
  for (const hit of battles) {
    const key = hit.userId || 'anonymous:' + (hit.displayName ?? '')
    const group = members.get(key) ?? []
    group.push(hit)
    members.set(key, group)
  }
  return [...members]
    .map(([id, rows]) => {
      const comparison = byId.get(id)
      const latest = rows.find((hit) => hit.displayName)
      return {
        name: memberName(latest?.displayName ?? null, id),
        damage: rows.reduce((sum, h) => sum + (h.damageDealt ?? 0), 0),
        tokens: rows.length,
        primes: rows.filter((h) => !main(h)).length,
        relative:
          comparison && comparison.total_battles > 0
            ? comparison.avg_vs_guild
            : null
      }
    })
    .sort(
      (a, b) =>
        b.damage - a.damage ||
        b.tokens - a.tokens ||
        a.name.localeCompare(b.name)
    )
}

// Most recent first, as ordered by the season log.
export function raidReport(
  hits: readonly RaidHit[],
  sequence: readonly string[],
  comparisons: readonly Comparison[] = []
) {
  const levels = sequence.length ? sequence : observedLevels(hits)
  const battles = hits.filter(battle)
  const buckets = new Map<number, Map<string, RaidHit[]>>()
  for (const hit of hits) {
    const level = levelCodeFrom(hit.rarity, hit.set)
    const loop = hit.loopIndex
    if (!level || !levels.includes(level) || loop == null || loop < 0) continue
    const sets = buckets.get(loop) ?? new Map<string, RaidHit[]>()
    const group = sets.get(level) ?? []
    group.push(hit)
    sets.set(level, group)
    buckets.set(loop, sets)
  }
  const passes = [...buckets.entries()].sort(([a], [b]) => a - b)
  const loops = passes.map(([loop, sets], index) => {
    const final = sets.get(levels[levels.length - 1]!) ?? []
    const cleared =
      index < passes.length - 1 ||
      (sequence.length > 0 &&
        final.some((hit) => main(hit) && hit.remainingHp === 0))
    const complete =
      cleared && levels.every((level) => sets.get(level)?.some(main))
    const rows = [...sets.values()].flat()
    return {
      number: loop + 1,
      tokens: rows.filter(battle).length,
      complete,
      minutes: complete ? elapsed(rows) : null
    }
  })
  const stages = levels.map((level) => {
    const groups = passes.map(([, sets]) => sets.get(level))
    const clears = groups.map((group, i) =>
      group
        ? encounter(
            group,
            Boolean(loops[i]?.complete) ||
              group.some((h) => main(h) && h.remainingHp === 0)
          )
        : null
    )
    const tokens = clears.map((clear) =>
      clear ? clear.main + clear.side : null
    )
    const completed = groups.flatMap((g, i) =>
      loops[i]?.complete && g ? g : []
    )
    const assetName =
      groups.flat().find((hit) => hit && main(hit) && hit.Name)?.Name ?? ''
    return {
      level,
      assetName,
      name: assetName ? getBossDisplayName(assetName) : '',
      tokens,
      clears,
      median: median(completed.filter(main)),
      minutes: mean(
        clears.flatMap((c, i) =>
          loops[i]?.complete && c?.minutes != null ? [c.minutes] : []
        )
      ),
      average: mean(
        tokens.flatMap((t, i) => (t !== null && loops[i]?.complete ? [t] : []))
      )
    }
  })
  return {
    players: memberTotals(battles, comparisons),
    tokens: battles.length,
    primes: battles.filter((hit) => !main(hit)).length,
    damage: battles.reduce((sum, hit) => sum + (hit.damageDealt ?? 0), 0),
    loops,
    stages,
    average: mean(
      loops.filter((loop) => loop.complete).map((loop) => loop.tokens)
    )
  }
}
export type RaidReport = ReturnType<typeof raidReport>
