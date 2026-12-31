type Attack = {
  displayName: string | null
  Name: string | null
  rarity: string | null
  set: string | number | null
  damageDealt: number | null
  startedOn: string | null
}

type WeeklyBatch = (
  rows: Float64Array,
  groups: number,
  weekAgo: number
) => Uint8Array

// The query supplies the two-week lower bound. Preserve its order within
// each member/boss/tier, including repeated attacks at the same instant.
export function weeklyImprovement(
  attacks: readonly Attack[],
  weekAgo: number,
  batch?: WeeklyBatch | null
) {
  const ids = new Map<string, number>()
  const names: string[] = []
  const rows: number[] = []
  let numeric = true
  for (const r of attacks) {
    if (!r.displayName || !r.Name || r.damageDealt == null || !r.startedOn)
      continue
    const time = Date.parse(r.startedOn)
    if (!Number.isFinite(time)) continue
    const key = `${r.displayName}|${r.Name}|${r.rarity ?? ''}|${r.set ?? ''}`
    let id = ids.get(key)
    if (id === undefined) {
      id = names.length
      ids.set(key, id)
      names.push(r.displayName)
    }
    numeric &&= Number.isFinite(r.damageDealt)
    rows.push(id, time, r.damageDealt)
  }
  if (batch && numeric && rows.length) {
    try {
      const flags = batch(Float64Array.from(rows), names.length, weekAgo)
      if (
        flags instanceof Uint8Array &&
        flags.length === names.length &&
        flags.every((flag) => flag <= 1)
      )
        return new Set(names.filter((_, i) => flags[i])).size
    } catch {
      // Replay the same indexed rows if the optional module traps.
    }
  }
  const totals = names.map(() => ({
    recent: 0,
    prior: 0,
    recentCount: 0,
    priorCount: 0
  }))
  for (let i = 0; i < rows.length; i += 3) {
    const group = totals[rows[i]!]!
    if (rows[i + 1]! >= weekAgo) {
      group.recent += rows[i + 2]!
      group.recentCount++
    } else {
      group.prior += rows[i + 2]!
      group.priorCount++
    }
  }
  const improved = new Set<string>()
  totals.forEach((g, i) => {
    if (
      g.recentCount >= 2 &&
      g.priorCount >= 2 &&
      g.recent / g.recentCount > (g.prior / g.priorCount) * 1.05
    )
      improved.add(names[i]!)
  })
  return improved.size
}
