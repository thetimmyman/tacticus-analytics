export const queryKeys = {
  fiveSeasonAverages: (guild: string, season: number) =>
    ['five-season-averages', guild, season] as const,
  rosterMembership: (guild: string) => ['roster-membership', guild] as const,
  tokenStats: (
    guild: string,
    season: number,
    includeCluster: boolean,
    historySeasons = 1
  ) => ['token-stats', guild, season, includeCluster, historySeasons] as const,
  tokenBurnStats: (guild: string, season: string) =>
    ['token-burn-stats', guild, season] as const,
  targetWeightedTokenPerformance: (
    guild: string,
    season: string,
    compareMode: string,
    clusterCode: string,
    rarities: string,
    includePrimes: boolean,
    historySeasons = 1
  ) =>
    [
      'target-weighted-token-performance',
      guild,
      season,
      compareMode,
      clusterCode,
      rarities,
      includePrimes,
      historySeasons
    ] as const
}
