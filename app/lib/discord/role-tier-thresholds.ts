export type TierRow = {
  tier_optimal_pct?: number | null
  tier_strong_pct?: number | null
  tier_suitable_pct?: number | null
}

// The picker and role assignment must agree even when a guild customizes its cutoffs.
export function roleThresholds(row?: TierRow | null) {
  return {
    optimal: row?.tier_optimal_pct ?? 100,
    strong: row?.tier_strong_pct ?? 80,
    suitable: row?.tier_suitable_pct ?? 60
  }
}
export type RoleThresholds = ReturnType<typeof roleThresholds>
