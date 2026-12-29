type PrefixBatch = (
  text: Uint8Array,
  ends: Uint32Array,
  owned: number
) => Uint32Array

// Tokens are already normalized to ASCII letters and digits. The exact map
// can prefer a later powered entry, so never use its order for prefix ties.
export function rosterIndex<T extends { tokens: string[] }>(
  entries: T[],
  exact: Map<string, T>,
  normalize: (name: string) => string
) {
  const matches = new Map<string, T | null>()
  function prefix(key: string) {
    for (const entry of entries) {
      for (const token of entry.tokens) {
        if (
          token.length >= 4 &&
          (token.startsWith(key) || key.startsWith(token))
        )
          return entry
      }
    }
    return null
  }
  function find(name: string, onPrefix?: () => void): T | null {
    const cached = matches.get(name)
    if (cached !== undefined) return cached
    const key = normalize(name)
    let result: T | null = exact.get(key) ?? null
    if (!result && key.length >= 4) {
      onPrefix?.()
      const prepared = matches.get(name)
      result = prepared === undefined ? prefix(key) : prepared
    }
    matches.set(name, result)
    return result
  }
  // Avoid a second walk over every team when almost all names resolve exactly.
  function forTeams(teams: string[][], run: PrefixBatch | null) {
    if (!run || exact.size < 64 || teams.length > 10000)
      return (name: string) => find(name)
    let misses = 0
    const onPrefix = () => {
      if (++misses === 8) prepare(teams, run)
    }
    return (name: string) => find(name, onPrefix)
  }
  function prepare(teams: string[][], run: PrefixBatch) {
    const pending = new Map<string, string>()
    for (const team of teams)
      for (const name of team) {
        if (matches.has(name) || pending.has(name)) continue
        const key = normalize(name)
        const direct = exact.get(key)
        if (direct || key.length < 4) matches.set(name, direct ?? null)
        else pending.set(name, key)
      }
    if (pending.size * exact.size < 8192 || pending.size > 4096) return
    const words: string[] = []
    const owners: T[] = []
    for (const entry of entries)
      for (const token of entry.tokens) {
        if (token.length < 4) continue
        words.push(token)
        owners.push(entry)
      }
    for (const key of pending.values()) words.push(key)
    const size = words.reduce((n, word) => n + word.length, 0)
    if (size > 262144) return
    const text = new Uint8Array(size)
    const ends = new Uint32Array(words.length)
    let offset = 0
    for (const [i, word] of words.entries()) {
      for (let j = 0; j < word.length; j++) text[offset++] = word.charCodeAt(j)
      ends[i] = offset
    }
    try {
      const out = run(text, ends, owners.length)
      if (
        !(out instanceof Uint32Array) ||
        out.length !== pending.size ||
        out.some((id) => id > owners.length)
      )
        return
      let i = 0
      for (const name of pending.keys())
        matches.set(name, owners[out[i++]! - 1] ?? null)
    } catch {
      // Leave unresolved names to the scalar lookup during rollout.
    }
  }
  return { find: (name: string) => find(name), forTeams }
}
