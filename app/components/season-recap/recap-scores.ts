import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { isSweepRow } from '@/app/lib/calculations/utils/sweep-helpers'
import { versus } from './board'
import { memberName } from './labels'
import {
  byPerformance,
  recapMemberKey,
  squadKey,
  topSquad,
  type RaidHit
} from './raid-hits'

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
type Scores = {
  damage: number
  best: number | null
  team: ReturnType<typeof topSquad>
  performance: { median: number | null; avg: number | null; players: Player[] }
}

// One batch covers all targets, including their individual passes. Names and
// stable tie breaking stay in the report. Only dense slots cross WASM.
export function recapScores(
  groups: RaidHit[][],
  cache = new Map<string, string>(),
  hasSquadData = true
) {
  const targets = hasSquadData ? plannerBatch('recap_targets') : null
  const scoresOnly = targets ? null : plannerBatch('recap_scores')
  if ((!targets && !scoresOnly) || !groups.length) return null
  try {
    const length = groups.reduce((n, hits) => n + 2 + hits.length * 3, 0)
    if (length > 1_000_000) return null
    const input = new Float64Array(length)
    const squads = targets
      ? new Uint32Array((length - 2 * groups.length) / 3)
      : null
    const keys = ['']
    const ids = new Map<string, number>()
    let slot = 0
    let at = 0
    let expected = 0
    const tables: {
      members: Map<string, Member>
      baseline: number
      named: number
    }[] = []
    for (const hits of groups) {
      const members = new Map<string, Member>()
      let named = 0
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
        if (squads) {
          const key = squadKey(h, cache)
          if (key) {
            let id = ids.get(key)
            if (id === undefined) {
              id = keys.length
              keys.push(key)
              ids.set(key, id)
            }
            squads[slot] = id
            named++
          }
          slot++
        }
      }
      tables.push({ members, baseline: ordinary ? total / ordinary : 0, named })
      input[count] = members.size
      expected += (squads ? 6 : 2) + 5 * members.size
    }
    const out = targets && squads ? targets(input, squads) : scoresOnly?.(input)
    if (
      !(out instanceof Float64Array) ||
      out.length < expected ||
      out.length > expected + slot
    )
      return null
    const scores = new Map<RaidHit[], Scores>()
    const leaders = new Uint32Array(keys.length)
    at = 0
    slot = 0
    for (const [i, table] of tables.entries()) {
      const hits = groups[i]!
      const mid = out[at++]!
      const baseline = out[at++]!
      if (baseline !== table.baseline) return null
      const players: Player[] = []
      let high = -1
      let total = 0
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
        total += damage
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
      let team: ReturnType<typeof topSquad>
      if (squads) {
        if (out[at++] !== total || out[at++] !== high) return null
        const peak = out[at++]!
        const ties = out[at++]!
        if (
          !Number.isInteger(peak) ||
          peak < 0 ||
          !Number.isInteger(ties) ||
          ties < 0 ||
          (peak === 0) !== (table.named === 0) ||
          (ties === 0) !== (peak === 0) ||
          (peak === 1 && ties !== table.named) ||
          peak * ties > table.named
        )
          return null
        // Rust returns only first occurrences of tied leaders, in log order.
        let winner = ''
        let previous = -1
        for (let j = 0; j < ties; j++) {
          const row: number = out[at++]!
          if (!Number.isInteger(row) || row <= previous || row >= hits.length)
            return null
          previous = row
          const id = squads[slot + row]!
          const key = keys[id]
          if (!key || leaders[id] === i + 1) return null
          leaders[id] = i + 1
          if (!winner || key.localeCompare(winner) < 0) winner = key
        }
        team = {
          squad: winner ? winner.split(',') : [],
          usage: peak ? Math.round((peak * 100) / hits.length) : null
        }
        slot += hits.length
      } else {
        team = hasSquadData ? topSquad(hits, cache) : { squad: [], usage: null }
      }
      scores.set(hits, {
        damage: total,
        best: high === -1 ? null : Math.max(0, high),
        team,
        performance: {
          median: mid === -1 ? null : mid,
          avg: baseline || null,
          players: players.sort(byPerformance)
        }
      })
    }
    return at === out.length ? scores : null
  } catch {
    return null
  }
}
