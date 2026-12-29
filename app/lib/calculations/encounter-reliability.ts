import { plannerBatch } from '../../../packages/solver-core/src/wasmLoader.ts'

export const RELIABILITY_ROW_LIMIT = 20000

type Battle = {
  userId: string | null
  displayName: string | null
  encounterId: string | number | null
  damageDealt: string | number | null
}

type Member = { player_id: string | null; display_name: string | null }

// numeric columns can arrive as strings.
const parseDamage = (value: string | number | null): number => {
  if (value === null || value === undefined) return 0
  const n = typeof value === 'string' ? Number(value) : value
  return Number.isFinite(n) ? n : 0
}

export function encounterReliability(
  battleRows: Battle[],
  metaTeamRows: Member[]
) {
  const userIdToCurrentDisplayName = new Map<string, string>()
  for (const item of metaTeamRows) {
    if (item.player_id && item.display_name) {
      userIdToCurrentDisplayName.set(item.player_id, item.display_name)
    }
  }
  const run = plannerBatch('encounter_reliability')
  if (run && battleRows.length && battleRows.length <= RELIABILITY_ROW_LIMIT) {
    const result = packedReliability(
      battleRows,
      userIdToCurrentDisplayName,
      run
    )
    if (result) return result
  }
  type EncounterKey = string | number
  const encountersByUserId = new Map<
    string,
    { encounters: Map<EncounterKey, boolean>; displayName: string | null }
  >()
  const encountersByDisplayName = new Map<string, Map<EncounterKey, boolean>>()
  // Rows without an encounterId count as their own encounter.
  let syntheticEncounterCounter = 0

  for (const row of battleRows) {
    const isNonZero = parseDamage(row.damageDealt) > 0
    const encounterKey: EncounterKey =
      row.encounterId ?? `__row_${syntheticEncounterCounter++}`

    if (row.userId) {
      const agg = encountersByUserId.get(row.userId) ?? {
        encounters: new Map<EncounterKey, boolean>(),
        displayName: row.displayName
      }
      agg.encounters.set(
        encounterKey,
        (agg.encounters.get(encounterKey) ?? false) || isNonZero
      )
      if (!agg.displayName && row.displayName) agg.displayName = row.displayName
      encountersByUserId.set(row.userId, agg)
    } else if (row.displayName) {
      const encs =
        encountersByDisplayName.get(row.displayName) ??
        new Map<EncounterKey, boolean>()
      encs.set(encounterKey, (encs.get(encounterKey) ?? false) || isNonZero)
      encountersByDisplayName.set(row.displayName, encs)
    }
  }

  const scoreFromEncounters = (
    encs: Map<EncounterKey, boolean>
  ): number | null => {
    if (encs.size === 0) return null
    let nonZero = 0
    for (const ok of encs.values()) if (ok) nonZero++
    return (nonZero / encs.size) * 100
  }
  const reliabilityMap: Record<string, number> = {}
  for (const [userId, agg] of encountersByUserId) {
    const score = scoreFromEncounters(agg.encounters)
    if (score === null) continue
    const currentName =
      userIdToCurrentDisplayName.get(userId) ?? agg.displayName
    if (currentName) {
      reliabilityMap[currentName] = score
    }
  }
  for (const [displayName, encs] of encountersByDisplayName) {
    if (reliabilityMap[displayName] !== undefined) continue
    const score = scoreFromEncounters(encs)
    if (score === null) continue
    reliabilityMap[displayName] = score
  }
  return reliabilityMap
}

type Group = { index: number; name: string | null; rows: number }

function packedReliability(
  battles: Battle[],
  current: Map<string, string>,
  run: (rows: Uint32Array, groups: number) => Uint32Array
) {
  const users = new Map<string, Group>()
  const legacy = new Map<string, Group>()
  const encounters = new Map<string | number, number>()
  const rows = new Uint32Array(battles.length)
  let missing = 0
  let length = 0
  for (const row of battles) {
    const key = row.encounterId ?? `__row_${missing++}`
    const id = row.userId || row.displayName
    if (!id) continue
    const groups = row.userId ? users : legacy
    let group = groups.get(id)
    if (!group) {
      group = {
        index: users.size + legacy.size,
        name: row.displayName,
        rows: 0
      }
      groups.set(id, group)
    }
    group.name ||= row.displayName
    group.rows++
    let encounter = encounters.get(key)
    if (encounter === undefined) {
      encounter = encounters.size
      encounters.set(key, encounter)
    }
    // The query cap fits both dense ordinals into one word with a hit bit.
    rows[length++] =
      (group.index << 16) |
      (encounter << 1) |
      Number(parseDamage(row.damageDealt) > 0)
  }
  if (!length) return {}
  const count = users.size + legacy.size
  let counts: Uint32Array
  try {
    counts = run(rows.subarray(0, length), count)
  } catch {
    return null
  }
  if (!(counts instanceof Uint32Array) || counts.length !== count * 2)
    return null
  const result: Record<string, number> = {}
  for (const groups of [users, legacy]) {
    for (const [id, group] of groups) {
      const hits = counts[2 * group.index]!
      const total = counts[2 * group.index + 1]!
      if (!total || total > group.rows || hits > total) return null
      const name = groups === users ? (current.get(id) ?? group.name) : id
      if (name && (groups === users || result[name] === undefined))
        result[name] = (hits / total) * 100
    }
  }
  return result
}
