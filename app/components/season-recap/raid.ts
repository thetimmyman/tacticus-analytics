import {
  levelCodeFrom,
  ladderOrdinal,
  filterToLoopWindow,
  toLoopObservations
} from '@/app/lib/boss-assignments/loop-window'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  battle,
  main,
  median,
  topSquad,
  mostUsed,
  memberGroups,
  byPerformance,
  type RaidHit
} from './raid-hits'
import { seasonEncounters } from './single-boss'
import { clearSummary, recapStages } from './recap-stages'
export type { RaidHit } from './raid-hits'

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

function elapsed(hits: RaidHit[]) {
  const starts = hits.map((h) => Date.parse(h.startedOn ?? ''))
  const ends = hits.map((h) => Date.parse(h.completedOn ?? ''))
  const duration = Math.max(...ends) - Math.min(...starts)
  return Number.isFinite(duration) && duration >= 0 ? duration / 60000 : null
}

function encounterTotals(hits: RaidHit[]) {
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
  return {
    main: bosses.length,
    side: tokens.length - bosses.length,
    sides,
    median: median(bosses),
    bosses
  }
}

function encounter(
  hits: RaidHit[],
  cleared: boolean,
  batch: ReturnType<typeof recapStages>
) {
  const clear = batch?.clears.get(hits)
  const activity = batch?.summary?.clears.get(hits)
  const { bosses, ...totals } = clear
    ? clearSummary(clear)
    : encounterTotals(hits)
  return {
    ...totals,
    minutes: cleared
      ? activity
        ? activity.time.minutes
        : elapsed(hits)
      : null,
    ...(activity ? mostUsed(activity.teams, bosses.length) : topSquad(bosses))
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

function memberTotals(
  battles: RaidHit[],
  comparisons: readonly Comparison[],
  batch: ReturnType<typeof recapStages>
) {
  const byId = new Map(comparisons.map((row) => [row.playerId, row]))
  const members =
    batch?.summary?.players ??
    memberGroups(battles).map(({ rows, ...p }) => ({
      ...p,
      primes: rows.filter((h) => !main(h)).length
    }))
  return members
    .map(({ id, name, damage, tokens, primes }) => {
      const comparison = byId.get(id)
      return {
        name,
        damage,
        tokens,
        primes,
        relative:
          comparison &&
          comparison.total_battles > 0 &&
          Number.isFinite(comparison.avg_vs_guild)
            ? comparison.avg_vs_guild
            : null
      }
    })
    .sort(byPerformance)
}

// Most recent first, as ordered by the season log.
export function raidReport(
  hits: readonly RaidHit[],
  sequence: readonly string[],
  comparisons: readonly Comparison[] = []
) {
  const levels = sequence.length ? sequence : observedLevels(hits)
  const battles = hits.filter(battle)
  const excluded: RaidHit[] = []
  const buckets = new Map<number, Map<string, RaidHit[]>>()
  for (const hit of hits) {
    const level = levelCodeFrom(hit.rarity, hit.set)
    const loop = hit.loopIndex
    if (!level || !levels.includes(level) || loop == null || loop < 0) {
      if (battle(hit)) excluded.push(hit)
      continue
    }
    const sets = buckets.get(loop) ?? new Map<string, RaidHit[]>()
    const group = sets.get(level) ?? []
    group.push(hit)
    sets.set(level, group)
    buckets.set(loop, sets)
  }
  const passes = [...buckets.entries()].sort(([a], [b]) => a - b)
  const completion = passes.map(([loop, sets], index) => {
    const final = sets.get(levels[levels.length - 1]!) ?? []
    const cleared =
      index < passes.length - 1 ||
      (sequence.length > 0 &&
        final.some((hit) => main(hit) && hit.remainingHp === 0))
    const complete =
      cleared && levels.every((level) => sets.get(level)?.some(main))
    return { number: loop + 1, complete }
  })
  const batch = recapStages(passes, completion, battles, excluded, hits.length)
  const summary = batch?.summary
  const loops = completion.map(({ number, complete }, i) => {
    const clock = summary?.clocks[i]
    if (clock)
      return {
        number,
        complete,
        tokens: clock.tokens,
        minutes: complete ? clock.minutes : null
      }
    const rows = [...passes[i]![1].values()].flat()
    return {
      number,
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
              group.some((h) => main(h) && h.remainingHp === 0),
            batch
          )
        : null
    )
    const tokens = clears.map((clear) =>
      clear ? clear.main + clear.side : null
    )
    const stage = batch?.stages.get(level)
    const assetName =
      groups.flat().find((hit) => hit && main(hit) && hit.Name)?.Name ?? ''
    return {
      level,
      assetName,
      name: assetName ? getBossDisplayName(assetName) : '',
      tokens,
      clears,
      median: stage
        ? stage.median
        : median(
            groups
              .flatMap((g, i) => (loops[i]?.complete && g ? g : []))
              .filter(main)
          ),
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
    ...seasonEncounters(battles, loops, levels, summary?.cache),
    players: memberTotals(battles, comparisons, batch),
    tokens: battles.length,
    primes: summary?.primes ?? battles.filter((hit) => !main(hit)).length,
    damage:
      summary?.damage ??
      battles.reduce((sum, hit) => sum + (hit.damageDealt ?? 0), 0),
    loops,
    stages,
    average: mean(
      loops.filter((loop) => loop.complete).map((loop) => loop.tokens)
    )
  }
}
export type RaidReport = ReturnType<typeof raidReport>
