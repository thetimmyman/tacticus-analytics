import { indexOwnership } from '../meta/lineup-ownership.ts'
import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

export interface UnitSample {
  name: string
  owned: boolean
  appearances: number
  bosses: Set<string>
  total: number
  measured: number
}

export function sampleBatch(count: number) {
  return count >= 2048 && count <= 100_000
    ? plannerBatch('roster_samples')
    : null
}

export interface SampleRow {
  units: Map<string, string>
  boss: string
  damage: number | null
  missing: string[]
}

export function collectSample(
  samples: Map<string, UnitSample>,
  { units, boss, damage, missing }: SampleRow,
  roster: Set<string>
) {
  for (const [key, name] of units) {
    const sample = samples.get(key) ?? {
      name,
      owned: roster.has(key),
      appearances: 0,
      bosses: new Set<string>(),
      total: 0,
      measured: 0
    }
    if (!sample.owned) missing.push(name)
    sample.appearances++
    sample.bosses.add(boss)
    if (damage != null) {
      sample.total += damage
      sample.measured++
    }
    samples.set(key, sample)
  }
}

function index(value: number, size: number) {
  return Number.isInteger(value) && value >= 0 && value < size
}

export function batchSamples(
  run: NonNullable<ReturnType<typeof sampleBatch>>,
  rows: SampleRow[],
  requirements: string[][],
  roster: Set<string>,
  members: Set<string>[]
) {
  if (rows.length < 2048) return null
  const ownership = indexOwnership(requirements, members)
  if (!ownership || ownership.ids.size > 4096) return null
  const { packed, ids } = ownership
  const [offsets, units] = packed
  if (units.length > 1_000_000) return null
  const owned = new Uint8Array(ids.size)
  for (const [key, id] of ids) owned[id] = Number(roster.has(key))
  const bosses = new Map<string, number>()
  const data = new Float64Array(2 * rows.length)
  for (const [i, { boss, damage }] of rows.entries()) {
    if (damage != null && !Number.isFinite(damage)) return null
    if (!bosses.has(boss)) bosses.set(boss, bosses.size)
    data[2 * i] = bosses.get(boss)!
    data[2 * i + 1] = damage ?? NaN
  }
  const labels = [...bosses.keys()]
  if (labels.length > 512) return null
  let result: Float64Array
  try {
    result = run(offsets, units, owned, data)
  } catch {
    return null
  }
  if (!(result instanceof Float64Array)) return null
  const samples = new Map<string, UnitSample>()
  let cursor = 0
  let remaining = units.length
  let missing = 0
  for (const [key, id] of ids) {
    const first = result[cursor++]!
    const appearances = result[cursor++]!
    const measured = result[cursor++]!
    const total = result[cursor++]!
    const count = result[cursor++]!
    const name = rows[first]?.units.get(key)
    if (
      name === undefined ||
      !index(appearances - 1, rows.length) ||
      !index(measured, appearances + 1) ||
      !Number.isFinite(total) ||
      (!measured && total !== 0) ||
      !index(count - 1, Math.min(labels.length, appearances))
    )
      return null
    const seen = new Set<string>()
    for (let i = 0; i < count; i++) {
      const boss = labels[result[cursor++]!]
      if (boss === undefined || seen.has(boss)) return null
      seen.add(boss)
    }
    remaining -= appearances
    if (!owned[id]) missing += appearances
    samples.set(key, {
      name,
      owned: !!owned[id],
      appearances,
      measured,
      total,
      bosses: seen
    })
  }
  if (remaining || result.length !== cursor + missing) return null
  // Validate the entire suffix before touching the fallback's missing lists.
  let previous = -1
  for (let i = cursor; i < result.length; i++) {
    const pos = result[i]!
    if (!index(pos, units.length) || pos <= previous || owned[units[pos]!])
      return null
    previous = pos
  }
  let row = 0
  while (cursor < result.length) {
    const pos = result[cursor++]!
    while (pos >= offsets[row + 1]!) row++
    const key = requirements[row]![pos - offsets[row]!]!
    const entry = rows[row]!
    entry.missing.push(entry.units.get(key)!)
  }
  return { samples, packed }
}
