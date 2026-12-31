import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import {
  battle,
  main,
  recapMemberKey,
  squadKey,
  type RaidHit
} from './raid-hits'
import { memberName } from './labels'

function clock(index: number) {
  return { index, tokens: 0, minutes: null as number | null }
}
type Clock = ReturnType<typeof clock>
type Member = {
  index: number
  name: string | null
  tokens: number
  primes: number
  damage: number
}

export function activityBatch(
  battles: RaidHit[],
  excluded: RaidHit[],
  size: number,
  loops: number
) {
  if (size > 99999) return null
  const run = plannerBatch('recap_activity')
  if (!run) return null
  const input = new Float64Array(4 + size * 10)
  const members = new Map<string, Member>()
  // Pass order differs from log order, which decides names and stable ties.
  for (const h of battles) {
    const key = recapMemberKey(h)
    let m = members.get(key)
    if (!m) {
      m = { index: members.size, name: null, tokens: 0, primes: 0, damage: 0 }
      members.set(key, m)
    }
    m.name ||= h.displayName
    m.tokens++
    m.primes += Number(!main(h))
    m.damage += h.damageDealt ?? 0
  }
  const clocks = Array.from({ length: loops }, (_, i) => clock(i))
  const clears = new Map<
    RaidHit[],
    { time: Clock; teams: Map<string, number>; named: number }
  >()
  const cache = new Map<string, string>()
  let teams = 0
  let at = 4
  function event(h: RaidHit, lap = -1, clear = -1, team = -1) {
    const token = battle(h)
    input[at++] = token ? (h.damageDealt ?? -1) : -1
    input[at++] = token ? members.get(recapMemberKey(h))!.index : -1
    input[at++] = Number(!main(h))
    input[at++] = lap
    input[at++] = clear
    input[at++] = lap < 0 ? 0 : Date.parse(h.startedOn ?? '')
    input[at++] = lap < 0 ? 0 : Date.parse(h.completedOn ?? '')
    input[at++] = team
  }
  for (const h of excluded) {
    input[at++] = -1
    input[at++] = -1
    event(h)
  }
  return {
    begin(hits: RaidHit[], lap: number) {
      const time = clock(clocks.length)
      clocks.push(time)
      const group = new Map<string, number>()
      const clear = { time, teams: group, named: 0 }
      clears.set(hits, clear)
      return (h: RaidHit, target = -1, stage = -1) => {
        let team = -1
        if (battle(h)) {
          time.tokens++
          clocks[lap]!.tokens++
          if (main(h)) {
            const key = squadKey(h, cache)
            if (key) {
              clear.named++
              team = group.get(key) ?? teams++
              group.set(key, team)
            }
          }
        }
        input[at++] = target
        input[at++] = stage
        event(h, lap, time.index, team)
      }
    },
    finish(slots: number) {
      input.set([slots, members.size, clocks.length, teams])
      const out = run(input.subarray(0, at))
      let p = 2 * slots
      if (
        !(out instanceof Float64Array) ||
        out.length !== p + 3 * members.size + 2 * clocks.length + teams
      )
        return null
      const players = []
      let primes = 0,
        damage = 0
      for (const [id, m] of members) {
        const tokens = out[p++]!,
          sum = out[p++]!,
          sides = out[p++]!
        if (tokens !== m.tokens || sum !== m.damage || sides !== m.primes)
          return null
        players.push({
          id,
          name: memberName(m.name, id),
          tokens,
          damage: sum,
          primes: sides
        })
        primes += sides
        damage += sum
      }
      for (const c of clocks) {
        const tokens = out[p++]!,
          duration = out[p++]!
        if (
          tokens !== c.tokens ||
          !Number.isInteger(duration) ||
          duration < -1 ||
          duration > 1.728e16
        )
          return null
        c.tokens = tokens
        c.minutes = duration === -1 ? null : duration / 60000
      }
      for (const { teams: group, named } of clears.values()) {
        let total = 0
        for (const [key, index] of group) {
          const count = out[p + index]!
          if (!Number.isInteger(count) || count < 1) return null
          group.set(key, count)
          total += count
        }
        if (total !== named) return null
      }
      return {
        out: out.subarray(0, slots * 2),
        players,
        primes,
        damage,
        clocks,
        clears,
        cache
      }
    }
  }
}
