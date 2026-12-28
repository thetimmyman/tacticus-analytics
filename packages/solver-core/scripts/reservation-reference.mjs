// Independent reference for the orchestrator's TypeScript backward pass.
// Start each stable sort in player order and track remaining tokens.
export function referenceReservations(budgets, damage, fraction) {
  const players = Array.from(budgets, (total, index) => ({
    index,
    total,
    available: total
  }))
  const stages = damage.length / players.length
  const limit = Math.ceil((players.length * fraction) / stages)
  for (let stage = 0; stage < stages; stage++) {
    const offset = stage * players.length
    const ranked = [...players].sort(
      (a, b) => damage[offset + b.index] - damage[offset + a.index]
    )
    const picks = ranked.filter((p) => p.available > 0).slice(0, limit)
    for (const p of picks) {
      p.available = Math.max(0, p.available - Math.ceil(p.total * fraction))
    }
  }
  return Float64Array.from(players, (p) => p.total - p.available)
}
