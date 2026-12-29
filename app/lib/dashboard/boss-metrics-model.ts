import { buildLoopSummaries } from './boss-loops'
import {
  getRarityPrefix,
  normalizeRarity
} from '@tacticus/app-core/rarity-utils'
import type { Database } from '@tacticus/app-core/types'

import { formatHp } from './home-summary-utils'
import type {
  BossCombatMetrics,
  LandingPageBossOverview
} from './home-summary-types'
import {
  readNumericProp,
  readStringProp,
  toNonNegativeNumberOrNull,
  toNumber,
  toPositiveNumberOrNull
} from './_internal/coercion'

const DISPLAY_SET_OFFSET = 1
const RECENT_ACTIVITY_GRACE_MS = 15 * 60 * 1000

export const DEFAULT_BOSS: LandingPageBossOverview = {
  name: 'Current Boss (L1)',
  displayName: 'L1 Current Boss',
  rarity: 'Legendary',
  levelCode: 'L1',
  loop: 1,
  maxHp: 1_200_000_000,
  remainingHp: 180_000_000,
  hpPercentage: 85,
  formattedMaxHp: '1.2B',
  formattedRemainingHp: '180M',
  encounterId: 0
}

type EotGrRow = Database['public']['Tables']['EOT_GR_data']['Row']

export type BossBattleRecord = Partial<
  Pick<
    EotGrRow,
    | 'damageDealt'
    | 'damageType'
    | 'loopIndex'
    | 'set'
    | 'startedOn'
    | 'completedOn'
    | 'timestamp'
    | 'remainingHp'
    | 'maxHp'
  >
>

export type BossTimeRecord = BossBattleRecord &
  Partial<Pick<EotGrRow, 'Name' | 'rarity' | 'encounterId'>>

export const buildBossOverview = (
  snapshotBoss?: Record<string, unknown> | null,
  fallback?: Record<string, unknown> | null
): LandingPageBossOverview => {
  const source = snapshotBoss ?? fallback
  if (!source) return DEFAULT_BOSS

  const rarityRaw = (source.rarity ?? source.tier) as
    string | number | undefined
  let derivedRarity: 'Legendary' | 'Mythic' = 'Legendary'
  if (rarityRaw === 'Mythic' || rarityRaw === 'Legendary') {
    derivedRarity = rarityRaw
  } else if (typeof rarityRaw === 'number') {
    derivedRarity = rarityRaw >= 5 ? 'Mythic' : 'Legendary'
  }

  const rawSet =
    toNonNegativeNumberOrNull(readNumericProp(source, ['set', 'Set'])) ?? 0
  const displaySet = Math.trunc(rawSet) + DISPLAY_SET_OFFSET
  const tierLabel = readStringProp(source, ['tier_label'])
  const loopRaw = readNumericProp(source, ['loop'])
  const loop = loopRaw !== null ? Math.trunc(loopRaw) : null
  const normalizedRarity = normalizeRarity(derivedRarity)
  const prefix = normalizedRarity ? getRarityPrefix(normalizedRarity) : 'L'
  const name =
    readStringProp(source, ['boss_name', 'Name', 'name']) ?? DEFAULT_BOSS.name
  const maxHp =
    toPositiveNumberOrNull(readNumericProp(source, ['max_hp', 'maxHp'])) ??
    DEFAULT_BOSS.maxHp
  const remainingHp =
    toNonNegativeNumberOrNull(
      readNumericProp(source, ['hp_remaining', 'remainingHp'])
    ) ?? DEFAULT_BOSS.remainingHp
  const hpPercentageRaw = readNumericProp(source, ['hp_percentage'])
  // Preserve fractional HP so live edges (<1% or just above a prime stop) stay accurate.
  const hpPercentage =
    hpPercentageRaw !== null && Number.isFinite(hpPercentageRaw)
      ? Math.max(0, Math.min(100, hpPercentageRaw))
      : maxHp > 0
        ? Math.max(0, Math.min(100, (remainingHp * 100) / maxHp))
        : DEFAULT_BOSS.hpPercentage
  const levelCode = tierLabel ?? `${prefix}${displaySet}`
  const encounterRaw = readNumericProp(source, [
    'encounterId',
    'encounter_id',
    'EncounterId'
  ])
  const encounterId =
    encounterRaw !== null && Number.isFinite(encounterRaw)
      ? Math.trunc(encounterRaw)
      : 0

  return {
    name,
    displayName: `${levelCode} ${name}`.trim(),
    rarity: derivedRarity,
    levelCode,
    loop: loop ?? null,
    maxHp,
    remainingHp,
    hpPercentage,
    formattedMaxHp: formatHp(maxHp),
    formattedRemainingHp: formatHp(remainingHp),
    encounterId
  }
}

export const calculateBossCombatMetrics = (
  records: BossBattleRecord[],
  now = Date.now()
): BossCombatMetrics | null => {
  if (records.length === 0) return null
  const loops = buildLoopSummaries(records)
  const current = loops.at(-1)
  if (!current) return null
  const completed = loops.filter((loop) => loop.defeated)
  const averageTokens =
    completed.length > 0
      ? completed.reduce((sum, loop) => sum + loop.tokens, 0) / completed.length
      : null
  const totalDamage = records.reduce(
    (sum, row) => sum + toNumber(row.damageDealt),
    0
  )
  let currentElapsedMs: number | null = null
  if (current.firstStart !== null) {
    if (current.defeated && current.lastEnd !== null) {
      currentElapsedMs = Math.max(0, current.lastEnd - current.firstStart)
    } else if (current.lastEnd !== null) {
      const end =
        now - current.lastEnd <= RECENT_ACTIVITY_GRACE_MS
          ? now
          : current.lastEnd
      currentElapsedMs = Math.max(0, end - current.firstStart)
    } else {
      currentElapsedMs = Math.max(0, now - current.firstStart)
    }
  }
  const previous = completed
    .filter((loop) => loop.sequence < current.sequence)
    .at(-1)
  const previousDuration =
    previous?.firstStart != null && previous.lastEnd != null
      ? Math.max(0, previous.lastEnd - previous.firstStart)
      : null
  return {
    currentLoopIndex: Math.max(0, Math.trunc(current.displayLoop) - 1),
    currentBattleCount: current.tokens,
    currentElapsedMs,
    previousLoopDurationMs: previousDuration,
    previousLoopTokens: previous?.tokens ?? null,
    averageTokensToKill:
      averageTokens !== null ? Number(averageTokens.toFixed(1)) : null,
    averageDamagePerHit:
      records.length > 0 && Number.isFinite(totalDamage / records.length)
        ? totalDamage / records.length
        : null,
    playerAverageDamagePerHit: null
  }
}

export { calculateAverageDamagePerHour } from './boss-hourly'
