/** One stored atlas row with a clear, well-supported typical damage. */
export const atlasRow = (
  overrides: Record<string, unknown> & { typical_damage?: number | null }
) => {
  const typical = overrides.typical_damage ?? null
  return {
    team_hash: 'team',
    team_composition: 'Alpha, Beta, Delta, ExampleFive, Gamma',
    meta_team: 'Meta' as string | null,
    boss_type: 'boss-1',
    boss_unit_id: null,
    sub_boss_name: null,
    encounter_index: 1,
    rarity_set: 'L1',
    season: 'S1',
    attack_count: 40,
    damage_avg: typical,
    damage_p90: typical,
    runs: 40,
    kills: 0,
    weak_runs: 0,
    players: 20,
    guilds: 4,
    run_p10: typical,
    run_p25: typical,
    run_median: typical,
    run_mean: typical,
    power_median: 1000,
    reference_power: 1000,
    power_slope: 1,
    typical_low: typical === null ? null : typical * 0.99,
    typical_high: typical === null ? null : typical * 1.01,
    ...overrides,
    typical_damage: typical
  }
}

/** Applies the loader's own `season and bosses` filter to plain rows. */
export const matchesSeasonBosses =
  (filter: string) => (row: Record<string, unknown>) =>
    [
      ...filter.matchAll(
        /and\(season\.eq\."([^"]*)",boss_type\.in\.\(([^)]*)\)\)/g
      )
    ].some(
      ([, season, bosses]) =>
        row.season === season &&
        bosses!.split(',').includes(`"${String(row.boss_type)}"`)
    )
