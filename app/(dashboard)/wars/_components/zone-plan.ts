export type Plan = ReadonlyMap<string, string[]>
export type PlanChange = { zoneId: string; before: string[]; after: string[] }
export type Level = 1 | 2 | 3 | 4 | 5
export type Member = {
  display_name: string
  player_level: number | null
  avatar_unit_id: string | null
}
export type Location = { zoneId: string }
type Live = { zone_type: string; assigned_players: string[] }
export const capacity = 2

export function uniqueRoster(
  rows: Array<Omit<Member, 'display_name'> & { display_name: string | null }>
) {
  const names = new Map<string, Member>()
  const duplicates = new Set<string>()
  for (const row of rows) {
    const name = row.display_name
    if (!name?.trim()) continue
    if (names.has(name)) duplicates.add(name)
    names.set(name, { ...row, display_name: name })
  }
  for (const name of duplicates) names.delete(name)
  return { members: [...names.values()], duplicates: [...duplicates] }
}

export function levelFor(rows: Array<Pick<Member, 'player_level'>>) {
  const levels = rows.flatMap((m) =>
    m.player_level && m.player_level > 0 ? [m.player_level] : []
  )
  if (!levels.length) return null
  const average = Math.round(levels.reduce((a, b) => a + b, 0) / levels.length)
  const level: Level =
    average >= 70
      ? 5
      : average >= 60
        ? 4
        : average >= 50
          ? 3
          : average >= 40
            ? 2
            : 1
  return { average, level }
}

export function placements(plan: Plan, person: string) {
  return [...plan]
    .filter(([, people]) => people.includes(person))
    .map(([id]) => id)
}

export function removePlayer(plan: Plan, person: string, id: string): Plan {
  const current = plan.get(id)
  if (!current?.includes(person)) return plan
  return new Map(plan).set(
    id,
    current.filter((name) => name !== person)
  )
}

export function movePlayer(plan: Plan, person: string, id: string): Plan {
  const current = plan.get(id) ?? []
  if (!person.trim() || current.includes(person) || current.length >= capacity)
    return plan
  const next = new Map(plan)
  for (const from of placements(plan, person))
    next.set(
      from,
      (plan.get(from) ?? []).filter((name) => name !== person)
    )
  next.set(id, [...current, person])
  return next
}

export function clearLayout(plan: Plan, zones: Location[]) {
  const next = new Map(plan)
  for (const zone of zones) next.set(zone.zoneId, [])
  return next
}

export function autoAssign(
  plan: Plan,
  zones: (Location & { recommendedPower: number })[],
  members: Member[],
  mode: 'fill' | 'replace'
): Plan {
  const next = mode === 'replace' ? clearLayout(plan, zones) : new Map(plan)
  const used = new Set([...next.values()].flat())
  const available = members
    .filter((p) => !used.has(p.display_name))
    .sort((a, b) => (b.player_level ?? 0) - (a.player_level ?? 0))
  for (const { zoneId } of [...zones].sort(
    (a, b) => b.recommendedPower - a.recommendedPower
  )) {
    const current = next.get(zoneId) ?? []
    if (current.length >= capacity) continue
    const incoming = available.splice(0, capacity - current.length)
    if (incoming.length)
      next.set(zoneId, [...current, ...incoming.map((p) => p.display_name)])
  }
  return next
}

export function sortByLive<T extends Location>(
  zones: T[],
  live: { zone_type: string; zone_number: number }[]
): T[] {
  const unused = new Map(zones.map((zone) => [zone.zoneId, zone]))
  const positions = new Map<number, T>()
  for (const row of live) {
    const zone = unused.get(row.zone_type)
    const pos = row.zone_number - 1
    if (
      !zone ||
      !Number.isInteger(pos) ||
      pos < 0 ||
      pos >= zones.length ||
      positions.has(pos)
    )
      continue
    positions.set(pos, zone)
    unused.delete(zone.zoneId)
  }
  const rest = [...unused.values()]
  return zones.map((_, i) => positions.get(i) ?? rest.shift()!)
}

export function updateFromLive(
  plan: Plan,
  live: Live[],
  zones: Location[]
): Plan | null {
  const names = new Set<string>()
  const ids = new Set<string>()
  for (const { zone_type: id, assigned_players: players } of live) {
    if (
      ids.has(id) ||
      !zones.some((z) => z.zoneId === id) ||
      players.length > capacity
    )
      return null
    for (const name of players) {
      if (!name.trim() || names.has(name)) return null
      names.add(name)
    }
    ids.add(id)
  }
  // Only overwrite reported positions. Moving someone vacates their previous slot.
  const next = new Map(plan)
  for (const [id, players] of plan)
    if (!ids.has(id))
      next.set(
        id,
        players.filter((n) => !names.has(n))
      )
  for (const row of live) next.set(row.zone_type, [...row.assigned_players])
  return next
}

function equal(a: string[], b: string[]) {
  return a.length === b.length && a.every((name, i) => name === b[i])
}

export function planChanges(saved: Plan, draft: Plan): PlanChange[] {
  const changes: PlanChange[] = []
  for (const zoneId of new Set([...saved.keys(), ...draft.keys()])) {
    const before = saved.get(zoneId) ?? []
    const after = draft.get(zoneId) ?? []
    if (!equal(before, after)) changes.push({ zoneId, before, after })
  }
  return changes
}

/** Re-read just before a save. Keep unrelated officer edits and accept an
 * already saved response after a connection was interrupted. */
export function reviewSave(latest: Plan, changes: PlanChange[]) {
  const writes: PlanChange[] = []
  const merged = new Map(latest)
  for (const change of changes) {
    const current = latest.get(change.zoneId) ?? []
    if (equal(current, change.after)) continue
    if (!equal(current, change.before)) return null
    writes.push(change)
    merged.set(change.zoneId, change.after)
  }
  for (const { after, before } of changes) {
    if (
      after.some(
        (name) => !before.includes(name) && placements(merged, name).length > 1
      )
    )
      return null
  }
  return { writes, merged }
}
