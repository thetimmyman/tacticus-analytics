type Candidate = { boss_unit_id: string | null; boss_type: string }
type GroupBatch = (
  rows: Uint32Array,
  types: Uint32Array,
  cap: number
) => Uint32Array

export function shouldBatchGroups(rows: number, bosses: number) {
  return bosses >= 8 && rows * bosses >= 32_000
}

// The route supplies distinct unit IDs and rows already sorted by damage.
export function groupCandidates<T extends Candidate>(
  rows: T[],
  keys: string[],
  types: Record<string, string>,
  cap: number,
  run?: GroupBatch | null
): Record<string, T[]> {
  if (run && shouldBatchGroups(rows.length, keys.length)) {
    try {
      const slots = new Map(keys.map((key, i) => [key, i + 1]))
      const kinds = new Map<string, number>()
      const expected = Uint32Array.from(keys, (key) => {
        const kind = types[key]
        if (!kind) return 0
        if (!kinds.has(kind)) kinds.set(kind, kinds.size + 1)
        return kinds.get(kind)!
      })
      const packed = new Uint32Array(rows.length * 2)
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        if (!row) continue
        packed[2 * i] = slots.get(row.boss_unit_id ?? '') ?? 0
        packed[2 * i + 1] = kinds.get(row.boss_type) ?? 0
      }
      const hits = run(packed, expected, cap)
      if (
        hits instanceof Uint32Array &&
        hits[0] === rows.length &&
        hits.length <= 1 + keys.length * cap
      ) {
        const groups: Record<string, T[]> = Object.create(null)
        let last = -1
        for (let i = 1; i < hits.length; i++) {
          const index = hits[i]
          if (
            index === undefined ||
            index <= last ||
            index >= rows.length * keys.length
          )
            throw Error('Invalid candidate index')
          last = index
          const key = keys[index % keys.length]
          const row = rows[Math.floor(index / keys.length)]
          if (key === undefined || !row) throw Error('Missing candidate')
          const group = (groups[key] ??= [])
          if (group.length >= cap) throw Error('Candidate limit exceeded')
          group.push(row)
        }
        return groups
      }
    } catch {
      // Rebuild from the original ranked rows on a trap or malformed output.
    }
  }
  const groups: Record<string, T[]> = Object.create(null)
  for (const row of rows) {
    if (!row) continue
    for (const key of keys) {
      const expected = types[key]
      if (
        row.boss_unit_id === key ||
        (expected && row.boss_type === expected)
      ) {
        const group = (groups[key] ??= [])
        if (group.length < cap) group.push(row)
      }
    }
  }
  return groups
}
