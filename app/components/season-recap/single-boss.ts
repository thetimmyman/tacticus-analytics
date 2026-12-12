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
  main,
  median,
  memberGroups,
  topSquad,
  type RaidHit
} from './raid-hits'
import { amount, versus, type Board } from './board'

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

function targetStats(id: number, set: RaidHit[]) {
  const hits = set.filter((h) => h.encounterId === id)
  const sides =
    id === 0
      ? [...new Set(set.filter((h) => !main(h)).map((h) => h.encounterId))]
          .sort((a, b) => a - b)
          .map((side) => {
            const rows = set.filter((h) => h.encounterId === side)
            return { name: identity(rows, side).name, tokens: rows.length }
          })
      : []
  return {
    tokens: hits.length,
    damage: damage(hits),
    median: median(hits),
    best: best(hits),
    sides,
    ...topSquad(hits),
    ...performance(hits)
  }
}

export function seasonEncounters(
  battles: RaidHit[],
  loops: Loop[],
  levels: readonly string[]
) {
  // A first-pass fight may have no loop index. Group on the level first and
  // only narrow to a pass after the overall totals have been established.
  const byLevel = new Map<string, RaidHit[]>()
  for (const hit of battles) {
    const level = levelCodeFrom(hit.rarity, hit.set)
    if (!level) continue
    const group = byLevel.get(level) ?? []
    group.push(hit)
    byLevel.set(level, group)
  }
  const ordered = [...byLevel].sort(
    ([a], [b]) => (ladderOrdinal(b) ?? 0) - (ladderOrdinal(a) ?? 0)
  )
  const sets = ordered.map(([level, hits]) => {
    const bosses = hits.filter(main)
    const sides = [
      ...new Set(hits.filter((h) => !main(h)).map((h) => h.encounterId))
    ]
      .sort((a, b) => a - b)
      .map(
        (id) =>
          identity(
            hits.filter((h) => h.encounterId === id),
            id
          ).name
      )
    return {
      level,
      ...identity(bosses, 0),
      main: bosses.length,
      side: hits.length - bosses.length,
      damage: damage(hits),
      median: median(bosses),
      best: best(bosses),
      sides
    }
  })
  const bosses = ordered.flatMap(([level, hits]) => {
    const ids = [...new Set(hits.map((h) => h.encounterId))].sort(
      (a, b) => a - b
    )
    const passes = levels.includes(level)
      ? loops.map((loop) => ({
          ...loop,
          hits: hits.filter((h) => h.loopIndex === loop.number - 1)
        }))
      : []
    return ids.map((id) => ({
      key: level + ':' + id,
      level,
      id,
      ...identity(
        hits.filter((h) => h.encounterId === id),
        id
      ),
      season: targetStats(id, hits),
      loops: passes.flatMap((pass) =>
        pass.hits.some((h) => h.encounterId === id)
          ? [
              {
                number: pass.number,
                complete: pass.complete,
                stats: targetStats(id, pass.hits)
              }
            ]
          : []
      )
    }))
  })
  return { sets, bosses }
}

export type BossReport = ReturnType<typeof seasonEncounters>['bosses'][number]

export function bossBoard(
  guild: string,
  season: string,
  boss: BossReport,
  loopNumber?: number
): Board {
  const loop = boss.loops.find((l) => l.number === loopNumber)
  if (loopNumber != null && !loop)
    throw Error('Boss was not fought on the selected loop')
  const data = loop?.stats ?? boss.season
  const phase = loop
    ? 'Loop ' + loop.number + (loop.complete ? '' : ' · Partial')
    : 'Overall season'
  const level = boss.level + (boss.id ? ' · Side ' + boss.id : '')
  return {
    guild,
    mode: 'Guild Raid',
    title: boss.name,
    period: ['Season ' + season, level, phase].join(' · '),
    stats: [
      {
        label: boss.id ? 'Side tokens' : 'Boss tokens',
        value: amount(data.tokens)
      },
      { label: 'Damage', value: amount(data.damage) },
      {
        label: 'Guild avg hit',
        value: data.avg == null ? '—' : amount(data.avg)
      },
      { label: 'Members', value: amount(data.players.length) }
    ],
    columns: ['Tokens', 'Scored', 'Avg hit', 'Best hit', 'Damage'],
    rows: data.players.map((p) => ({
      name: p.name,
      relative: p.relative,
      values: [p.tokens, p.scored, p.average, p.best, p.damage].map((v) =>
        v == null ? '—' : amount(v)
      )
    })),
    benchmark: 'vs guild',
    focus: {
      title: boss.name,
      assetName: boss.assetName,
      level,
      squad: data.squad,
      usage: data.usage,
      median: data.median,
      best: data.best,
      sides: data.sides
    },
    note: 'Ranked by scored hit average vs guild on this encounter. All attacks cost tokens. Zero damage and low finishing hits are unscored.'
  }
}
