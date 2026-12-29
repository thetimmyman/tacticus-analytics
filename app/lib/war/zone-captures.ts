import { plannerBatch } from '@tacticus/solver-core/wasmLoader'
import { getAttackerLineup } from './battle-signals'
import type { ChronologyRow, ZoneEventRow } from './zone-chronology'

// Only destroyed zones need an index. Duplicate events point to their first
// occurrence (one-based), with zero reserved for unobserved battle zones.
export function batchZoneCaptures(
  rows: ChronologyRow[],
  destroyed: ZoneEventRow[],
  failedByRow?: boolean[]
) {
  if (rows.length < 4096 || rows.length > 100_000 || destroyed.length > 100_000)
    return null
  const batch = plannerBatch('war_zone_captures')
  if (!batch) return null
  const wars = new Map<string, Map<string, number>>()
  const events = new Uint32Array(destroyed.length)
  for (let i = 0; i < destroyed.length; i++) {
    const { war_id, zone_id } = destroyed[i]!
    // Preserve legacy composite-key semantics for ambiguous separators.
    if (typeof zone_id !== 'string' || zone_id.includes(':')) return null
    let zones = wars.get(war_id)
    if (!zones) {
      zones = new Map()
      wars.set(war_id, zones)
    }
    const slot = zones.get(zone_id) ?? i + 1
    zones.set(zone_id, slot)
    events[i] = slot
  }

  const battles = new Uint32Array(rows.length * 3)
  // Bound total scratch space. Oversized lineups use the scalar path.
  const after = new Uint8Array(rows.length * 6)
  let cursor = 0
  // Sources: 0 skipped, 1 explicit loss, 2 defenders, 3 attacker fallback.
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    const zone = row.zone_id
    if (zone && row.attempt_result != null) {
      if (row.attempt_result === 'loss') {
        battles[3 * i + 1] = 1
      } else {
        if (typeof zone !== 'string' || zone.includes(':')) return null
        battles[3 * i] = wars.get(row.war_id)?.get(zone) ?? 0
        const defenders = row.defender_units_json
        const defending = Array.isArray(defenders) && defenders.length > 0
        const units = defending ? defenders : getAttackerLineup(row)
        battles[3 * i + 1] = defending ? 2 : 3
        if (units) {
          if (cursor + units.length > after.length) return null
          for (let j = 0; j < units.length; j++) {
            const unit = units[j]
            if (unit == null) return null
            const hp = (unit as Record<string, unknown>).remainingHPAfter
            after[cursor++] =
              hp == null ? 0 : typeof hp === 'number' && hp > 0 ? 2 : 1
          }
        }
      }
    }
    battles[3 * i + 2] = cursor
  }
  let result: Uint8Array
  try {
    result = batch(battles, after.subarray(0, cursor), events)
  } catch {
    return null
  }
  const n = rows.length
  if (!(result instanceof Uint8Array) || result.length !== n + events.length)
    return null
  const incomplete = new Set<string>()
  let matchedEvents = 0
  for (let i = 0; i < events.length; i++) {
    const match = result[n + i]!
    if (match > 1 || match !== result[n + events[i]! - 1]) return null
    if (match) matchedEvents++
    else incomplete.add(destroyed[i]!.war_id)
  }
  for (let i = 0; i < n; i++) {
    const status = result[i]!
    const source = battles[3 * i + 1]!
    if (status > 2 || (source < 2 ? status !== source : !status)) return null
    if (status && failedByRow) failedByRow[i] = status === 1
  }
  return { incompleteWarIds: [...incomplete].sort(), matchedEvents }
}
