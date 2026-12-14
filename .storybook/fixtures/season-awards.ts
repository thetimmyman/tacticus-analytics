import type { SeasonResults, SetWinner } from '@tacticus/app-core/votlw.types'
import { calculatePlayerPointsFromAwards } from '@/app/components/votlw/utils/votlwCalculations'
import type { VOTLWData } from '@/app/components/votlw/hooks/useVOTLWData'

const names = [
  'Vesper',
  'Cinder',
  'Kestrel',
  'Ivory',
  'Vox',
  'Orbit-06',
  'Sable',
  'Lumen',
  'Aster',
  'Flint',
  'Zephyr',
  'Rune',
  'NorthwatchAtTheEdgeOfTheGalaxy',
  'Io'
]
const bosses = [
  'Magnus',
  'Mortarion',
  'Ghazghkull',
  'AvatarOfKhaine',
  'Szarekh',
  'Mortarion',
  'Ghazghkull',
  'Magnus'
]
const podiums = [
  [0, 1, 3, 0, 2, 5, 6],
  [1, 4, 5, 1, 0, 7, 8],
  [2, 0, 4, 2, 3, 11, 9],
  [0, 3, 1, 4, 0, 8, 10],
  [1, 2, 0, 1, 1, 4, 3],
  [3, 1, 6, 3, 0, 9, 12],
  [4, 2, 0, 9, 2, 11, 13],
  [1, 0, 5, 1, 3, 7, -1]
] as const
const name = (i: number) => names[i] ?? ''
const stages: SetWinner[] = podiums.map(
  ([gold, silver, bronze, total, hit, first, second], i) => {
    const set = i % 5
    const avg = 479148 - 17457 * i
    return {
      set,
      rarity: i < 5 ? 'Legendary' : 'Mythic',
      levelString: (i < 5 ? 'L' : 'M') + (set + 1),
      bossName: bosses[i] ?? 'Magnus',
      gold: name(gold),
      goldValue: avg,
      silver: name(silver),
      silverValue: avg - 17983,
      bronze: name(bronze),
      bronzeValue: avg - 26839,
      mostDamage: name(total),
      mostDamageValue: avg * 4 + (gold === total ? 0 : 95178),
      biggestHit: name(hit),
      biggestHitValue: avg + 186931,
      sideBoss1: name(first),
      sideBoss1Value: avg - 113471,
      sideBoss2: name(second),
      sideBoss2Value: second < 0 ? undefined : avg - 141752
    }
  }
)
const awards: SeasonResults = {
  topKiller: { player: name(0), value: 8 },
  bestBomber: { player: name(1), value: 184470 },
  worstBomb: { player: name(13), value: 230 },
  almostHadHim: { player: name(4), boss: 'M3', hpLeft: 117 },
  firstToken: { player: name(0), time: '2026-01-05T11:02:03Z' },
  lastToken: { player: name(12), time: '2026-01-18T10:51:25Z' },
  tokenEfficiency: { player: name(3), ratio: 481219 },
  mostImproved: { player: name(9), improvementPct: 26.45 },
  mostDamage: { player: '', damage: 0 },
  bombMaster: { player: '', bombs: 0 },
  legendarySlayer: { player: '', kills: 0 },
  sideBossSlayer: { player: '', kills: 0 }
}
const stats = Object.fromEntries(
  names.map((player, i) => {
    const battleTokenCount = 28 - (i % 4)
    const sweepCount = i === 0 ? 6 : i % 3
    const crashCount = i % 2
    const effectiveTokenCount = battleTokenCount - sweepCount - crashCount
    return [
      player,
      {
        battleTokenCount,
        effectiveTokenCount,
        sweepCount,
        crashCount,
        totalDamage:
          (i === 3 ? 501270 : 428316 - i * 2151) * effectiveTokenCount,
        firstTokenTime:
          '2026-01-05T11:' + String(i + 2).padStart(2, '0') + ':03Z',
        bombCount: 10 - (i % 5),
        oneShotCount: i === 0 ? 2 : i % 3
      }
    ]
  })
)
export const exampleAwards: VOTLWData = {
  playerPoints: calculatePlayerPointsFromAwards(stages, awards, stats),
  seasonAwards: awards,
  setWinners: stages,
  guildLabel: 'Example Vanguard',
  offenderThreshold: 4,
  abuserThreshold: 5,
  applyTokenOffenderFiltering: true,
  ended: true,
  improvementUnavailable: false,
  missingUsage: false,
  attempts: names.reduce((total, _, i) => total + 28 - (i % 4), 0)
}
