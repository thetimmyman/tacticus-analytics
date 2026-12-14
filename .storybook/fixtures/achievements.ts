import { buildCollection } from '@/app/lib/achievements/collection'
import type { AchievementStats } from '@/app/lib/achievements/catalog'

export const awardPlayers = [
  {
    playerId: 'example-self',
    displayName: 'Example Vanguard',
    guildCode: 'EXAMPLE',
    role: 'officer',
    isSelf: true
  },
  {
    playerId: 'example-member',
    displayName: 'Example Navigator',
    guildCode: 'EXAMPLE',
    role: 'member',
    claimed: false
  },
  {
    playerId: 'example-long',
    displayName: 'ExampleVanguardWithAnExceptionallyLongDisplayName',
    guildCode: 'EXAMPLE',
    role: 'member'
  }
]
const progress: AchievementStats = {
  seasonCount: 43,
  submissionCount: 3648,
  battleTokenCount: 2485,
  bombCount: 1163,
  guildWarCount: 28,
  votlwGoldMedals: 4,
  votlwSilverMedals: 3,
  votlwBronzeMedals: 1,
  votlwBiggestHitAwards: 2,
  votlwPoints: 37.5,
  totalDamage: 224_999_999,
  bestHit: 2_485_300,
  bestBomb: 439785,
  maxSeasonDamage: 14760442,
  killCount: 97,
  primeKills: 65,
  sideBossKills: 5,
  maxSweepsInSeason: 14,
  perfectHits: 13,
  nearMisses: 97,
  rosterPower: 8_878_465,
  playerLevel: 52,
  rosterUnitCount: 123,
  diamondUnitCount: 38,
  legendaryUnitCount: 51,
  maxAbilityLevel: 50,
  activeDaysAllTime: 348,
  maxActiveDaysInSeason: 22,
  recentSubmissionCount: 32,
  linkedAccountCount: 6,
  appBasicsCompleted: 7,
  hasApiKey: true,
  hasDiscord: true,
  hasShareUrl: true,
  hasTimezone: true,
  hasBossPrefs: true,
  hasMetaTeams: true
}

export function awardResponse(playerId: string | null, scene: string) {
  if (scene === 'unlinked') return { targetPlayer: null }
  const player =
    awardPlayers.find((p) => p.playerId === playerId) ?? awardPlayers[0]!
  const { displayName, isSelf } = player
  const now = Date.now()
  const dates = new Map([
    [
      'damage_total_220m',
      { unlocked_at: new Date(now - 36 * 3600000).toISOString() }
    ],
    [
      'activity_days_180',
      { unlocked_at: new Date(now - 600_000).toISOString() }
    ],
    [
      'roster_player_level_52',
      { unlocked_at: new Date(now - 96 * 3600000).toISOString() }
    ]
  ])
  const stats = isSelf
    ? progress
    : playerId === 'example-member'
      ? { seasonCount: 2, totalDamage: 4_999_999 }
      : { killCount: 12, playerLevel: 6 }
  return {
    ...buildCollection(
      scene === 'fresh' ? {} : stats,
      scene === 'fresh' || scene === 'history' || !isSelf ? new Map() : dates
    ),
    historyUnavailable: scene === 'history',
    targetPlayer: {
      playerId: player.playerId,
      displayName,
      isSelf: Boolean(isSelf)
    }
  }
}
