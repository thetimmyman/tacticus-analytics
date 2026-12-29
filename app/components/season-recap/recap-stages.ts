import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { activityBatch } from './recap-activity'
import { battle, main, type RaidHit } from './raid-hits'

// Warm report savings including packing were under 0.02 ms at 128–256.
const MIN_STAGE_BATTLES = 512

function slot(index: number) {
  return {
    index,
    tokens: 0,
    count: 0,
    low: Infinity,
    high: -1,
    median: null as number | null
  }
}
type Slot = ReturnType<typeof slot>
type Side = Slot & { name: string }
type Clear = { bosses: RaidHit[]; boss: Slot; sides: Map<number, Side> }

function record(target: Slot, damage: number | null) {
  target.tokens++
  if (damage === null) return
  target.count++
  target.low = Math.min(target.low, damage)
  target.high = Math.max(target.high, damage)
}

// Each battle belongs to one clear target. Only main battles in complete
// loops also feed a pooled stage median. Keep names and squad rows local.
export function recapStages(
  passes: [number, Map<string, RaidHit[]>][],
  loops: { complete: boolean }[],
  rows: RaidHit[],
  excluded: RaidHit[],
  size: number
) {
  const battles = rows.length
  if (battles < MIN_STAGE_BATTLES || battles > 333333) return null
  const run = plannerBatch('recap_stages')
  try {
    const activity = activityBatch(rows, excluded, size, passes.length)
    if (!activity && !run) return null
    const input = new Float64Array(activity ? 0 : 1 + 3 * battles)
    let at = 1
    const slots: Slot[] = []
    const stages = new Map<string, Slot>()
    const clears = new Map<RaidHit[], Clear>()
    for (const [i, [, sets]] of passes.entries()) {
      for (const [level, hits] of sets) {
        const event = activity?.begin(hits, i)
        let stage = stages.get(level)
        if (!stage) {
          stage = slot(slots.length)
          slots.push(stage)
          stages.set(level, stage)
        }
        const boss = slot(slots.length)
        slots.push(boss)
        const bosses: RaidHit[] = []
        const sides = new Map<number, Side>()
        clears.set(hits, { bosses, boss, sides })
        for (const hit of hits) {
          if (!battle(hit)) {
            event?.(hit)
            continue
          }
          const damage = hit.damageDealt
          if (
            damage !== null &&
            (!Number.isInteger(damage) || damage < 0 || damage > 0xffffffff)
          )
            return null
          let target = boss
          let pooled = -1
          if (main(hit)) {
            bosses.push(hit)
            if (loops[i]!.complete) {
              pooled = stage.index
              record(stage, damage)
            }
          } else {
            const id = hit.encounterId
            if (!Number.isSafeInteger(id) || id <= 0) return null
            let side = sides.get(id)
            if (!side) {
              side = { ...slot(slots.length), name: '' }
              sides.set(id, side)
              slots.push(side)
            }
            side.name ||= hit.Name || ''
            target = side
          }
          record(target, damage)
          if (event) event(hit, target.index, pooled)
          else {
            input[at] = target.index
            input[at + 1] = pooled
            input[at + 2] = damage ?? -1
          }
          at += 3
        }
      }
    }
    if (at < 1 + MIN_STAGE_BATTLES * 3 || slots.length > 2 * ((at - 1) / 3))
      return null
    const summary = activity?.finish(slots.length)
    if (activity && !summary) return null
    if (!activity) input[0] = slots.length
    const out = summary?.out ?? run!(input.subarray(0, at))
    if (!(out instanceof Float64Array) || out.length !== slots.length * 2)
      return null
    for (const s of slots) {
      const mid = out[2 * s.index + 1]!
      if (out[2 * s.index] !== s.tokens) return null
      if (!s.count) {
        if (mid !== -1) return null
      } else {
        if (
          !Number.isInteger(mid * (s.count % 2 ? 1 : 2)) ||
          (s.count === 2 && mid !== (s.low + s.high) / 2) ||
          mid < s.low ||
          mid > s.high
        )
          return null
        s.median = mid
      }
    }
    return { stages, clears, summary }
  } catch {
    return null
  }
}

export function clearSummary({ bosses, boss, sides }: Clear) {
  return {
    main: boss.tokens,
    side: [...sides.values()].reduce((total, s) => total + s.tokens, 0),
    sides: [...sides]
      .sort(([a], [b]) => a - b)
      .map(([id, s]) => ({
        name: s.name || 'Side ' + id,
        tokens: s.tokens,
        median: s.median
      })),
    median: boss.median,
    bosses
  }
}
