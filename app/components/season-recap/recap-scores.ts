import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { isSweepRow } from '@/app/lib/calculations/utils/sweep-helpers'
import { versus } from './board'
import { memberName } from './labels'
import { byPerformance, recapMemberKey, type RaidHit } from './raid-hits'

// Warm full-report savings were below 0.1 ms at 128 and 256 battles.
export const MIN_RECAP_BATTLES = 512

type Member = {
  index: number
  name: string | null
  tokens: number
  damage: number
  best: number
}
type Player = {
  name: string
  tokens: number
  damage: number
  best: number | null
  scored: number
  average: number | null
  relative: number | null
}
type Scores = { median: number | null; avg: number | null; players: Player[] }

// One buffer covers all targets, including their individual passes. Names and
// stable tie breaking stay in the report. Only dense member slots cross WASM.
export function recapScores(groups: RaidHit[][]) {
  const run = plannerBatch('recap_scores')
  if (!run || !groups.length) return null
  try {
    const length = groups.reduce((n, hits) => n + 2 + hits.length * 3, 0)
    if (length > 1_000_000) return null
    const input = new Float64Array(length)
    let at = 0
    let expected = 0
    const tables: { members: Map<string, Member>; baseline: number }[] = []
    for (const hits of groups) {
      const members = new Map<string, Member>()
      let ordinary = 0
      let total = 0
      input[at++] = hits.length
      const count = at++
      for (const h of hits) {
        const value = h.damageDealt
        if (
          value !== null &&
          (!Number.isInteger(value) || value < 0 || value > 0xffffffff)
        )
          return null
        const key = recapMemberKey(h)
        let member = members.get(key)
        if (!member) {
          member = {
            index: members.size,
            name: null,
            tokens: 0,
            damage: 0,
            best: -1
          }
          members.set(key, member)
        }
        member.name ||= h.displayName
        member.tokens++
        member.damage += value ?? 0
        member.best = Math.max(member.best, value ?? -1)
        input[at++] = member.index
        input[at++] = value ?? -1
        const sweep = isSweepRow(h)
        if (!sweep && value !== null && value > 0) {
          ordinary++
          total += value
        }
        input[at++] = Number(sweep)
      }
      tables.push({ members, baseline: ordinary ? total / ordinary : 0 })
      input[count] = members.size
      expected += 2 + 5 * members.size
    }
    const out = run(input)
    if (!(out instanceof Float64Array) || out.length !== expected) return null
    const scores = new Map<RaidHit[], Scores>()
    at = 0
    for (const [i, table] of tables.entries()) {
      const mid = out[at++]!
      const baseline = out[at++]!
      if (baseline !== table.baseline) return null
      const players: Player[] = []
      let high = -1
      for (const [id, member] of table.members) {
        const tokens = out[at++]!
        const damage = out[at++]!
        const best = out[at++]!
        const scored = out[at++]!
        const sum = out[at++]!
        if (
          tokens !== member.tokens ||
          damage !== member.damage ||
          best !== member.best ||
          !Number.isInteger(scored) ||
          scored < 0 ||
          scored > tokens ||
          !Number.isSafeInteger(sum) ||
          sum < scored ||
          sum > damage ||
          (scored === 0 ? sum !== 0 : baseline <= 0 || sum > best * scored)
        )
          return null
        high = Math.max(high, best)
        const average = scored ? sum / scored : null
        players.push({
          name: memberName(member.name, id),
          tokens,
          damage,
          best: best === -1 ? null : best,
          scored,
          average,
          relative: average === null ? null : versus(average, baseline)
        })
      }
      if (
        !Number.isInteger(mid * 2) ||
        (high === -1 ? mid !== -1 : mid < 0 || mid > high)
      )
        return null
      scores.set(groups[i]!, {
        median: mid === -1 ? null : mid,
        avg: baseline || null,
        players: players.sort(byPerformance)
      })
    }
    return scores
  } catch {
    return null
  }
}
