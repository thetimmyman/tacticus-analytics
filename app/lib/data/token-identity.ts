export function isErasedTokenName(name: string | null | undefined) {
  return name?.startsWith('[DELETED_USER_') ?? false
}

// Erasure tombstones retain the game ID; they must not be rejoined to a named history.
export function tokenIdentityKey(
  playerId: string | null | undefined,
  displayName: string | null | undefined
): string | null {
  if (!playerId) return null
  return JSON.stringify([
    playerId,
    isErasedTokenName(displayName) ? displayName : null
  ])
}

export function uniqueTokenRows<
  T extends { player_id: string | null; display_name: string | null }
>(rows: readonly T[]): ReadonlyMap<string, T | undefined> {
  const index = new Map<string, T | undefined>()
  for (const row of rows) {
    const key = tokenIdentityKey(row.player_id, row.display_name)
    if (key !== null) index.set(key, index.has(key) ? undefined : row)
  }
  return index
}
