import { plannerBatch } from '../../../../../packages/solver-core/src/wasmLoader.ts'
import type { DamageModel } from '../damage-model'

type Target = { model: DamageModel; key: string }

export function batchFits(
  members: readonly { playerId: string }[],
  targets: Target[]
) {
  const cells = targets.length * members.length
  const batch =
    cells >= 512 && cells <= 200_000 ? plannerBatch('candidate_fits') : null
  if (!batch) return null
  const input = new Float64Array(2 * cells)
  let offset = 0
  for (const member of members) {
    for (const { model, key } of targets) {
      const stat = model.byPlayerTarget.get(member.playerId)?.get(key)
      if (stat) {
        input[offset] = stat.expectedDamage
        input[offset + 1] = stat.sampleCount
      }
      offset += 2
    }
  }
  try {
    const result = batch(input, targets.length)
    if (
      result instanceof Float64Array &&
      result.length === 2 * members.length &&
      result.every((n) => Number.isSafeInteger(n) && n >= 0)
    )
      return result
  } catch {
    // Keep the personal-only scalar estimator available during rollout.
  }
  return null
}
