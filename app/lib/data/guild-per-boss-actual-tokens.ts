import { db } from '@/app/lib/db'
import { initNodeSolver } from '@/app/lib/boss-assignments/init-node-solver'
import {
  plannerBatch,
  type SolverWasmModule
} from '@tacticus/solver-core/wasmLoader'
import { buildBattleRowsQuery } from '@/app/lib/data/battle-rows'
import { getAllBossHp } from '@/app/lib/data/boss-hp'
import { lookupPrimeBossHp } from '@/app/lib/data/prime-boss-hp'
import {
  getSeasonConfigById,
  getSeasonConfigForSeasonNumber,
  ROTATION_INDEX_OFFSET,
  SEASON_NUMBER_OFFSET,
  SEASON_ROTATION
} from '@/app/lib/loki/season-configs'
import { createComponentLogger } from '@/app/lib/logging'
import type { Database } from '@tacticus/app-core/types'

const logger = createComponentLogger('lib.data.guild-per-boss-actual-tokens')

type DamageRow = Pick<
  Database['public']['Tables']['EOT_GR_data']['Row'],
  | 'Name'
  | 'set'
  | 'encounterId'
  | 'damageDealt'
  | 'remainingHp'
  | 'maxHp'
  | 'Season'
  | 'rarity'
>

interface PerBossActual {
  bossKey: string
  season: string
  tokensToKill: number
  sampleCount: number
}

export type PerBossActualsByKey = Record<string, Omit<PerBossActual, 'bossKey'>>

function batchActuals(
  rows: DamageRow[],
  resolve: (row: DamageRow) => { bossKey: string; bossHp: number } | null,
  run: NonNullable<SolverWasmModule['boss_actuals']>
): PerBossActualsByKey | null {
  // A main slot depends on its name. A prime depends on the season's
  // rotation instead. Keep both indexes local to this guild read.
  const mains = new Map<string, number[]>()
  const primes = new Map<string, number[]>()
  const seasons = new Map<string, number>()
  const ids = new Map<string, number>()
  const keys: { bossKey: string; season: string }[] = []
  const hp: number[] = []
  const packed = new Float64Array(rows.length * 5)
  let offset = 0
  for (const row of rows) {
    if (!row.Name || !row.Season) continue
    const encounter = row.encounterId ?? 0
    const set = row.set ?? 0
    if (
      !Number.isInteger(set) ||
      set < 0 ||
      set > 4 ||
      !Number.isInteger(encounter) ||
      encounter < 0 ||
      encounter > 2
    )
      return null
    const index = encounter === 0 ? mains : primes
    const name = encounter === 0 ? row.Name : row.Season
    let slots = index.get(name)
    if (!slots) {
      slots = []
      index.set(name, slots)
    }
    const slot = (row.rarity === 'Mythic' ? 15 : 0) + set * 3 + encounter
    let id = slots[slot]
    if (id === undefined) {
      const boss = resolve(row)
      if (!boss) id = -1
      else {
        if (!Number.isFinite(boss.bossHp)) return null
        id = ids.get(boss.bossKey) ?? keys.length
        if (id === keys.length) {
          ids.set(boss.bossKey, id)
          keys.push({ bossKey: boss.bossKey, season: row.Season })
          hp.push(boss.bossHp)
        }
      }
      slots[slot] = id
    }
    if (id < 0) continue
    // Raw season strings are distinct even when rotation lookup parses
    // them to the same number. Assign ordinals only after HP admission.
    let season = seasons.get(row.Season)
    if (season === undefined) {
      season = seasons.size
      seasons.set(row.Season, season)
    }
    const damage = row.damageDealt ?? 0
    const remaining = row.remainingHp ?? 0
    const max = row.maxHp ?? 0
    if (
      !Number.isFinite(damage) ||
      !Number.isFinite(remaining) ||
      !Number.isFinite(max)
    )
      return null
    packed[offset++] = id
    packed[offset++] = season
    packed[offset++] = damage
    packed[offset++] = remaining
    packed[offset++] = max
  }
  let output: Float64Array
  try {
    output = run(packed.subarray(0, offset), Float64Array.from(hp))
  } catch {
    return null
  }
  const hits = offset / 5
  if (
    !(output instanceof Float64Array) ||
    output[0] !== hits ||
    output.length > 1 + 3 * keys.length ||
    (output.length - 1) % 3
  )
    return null
  const result: PerBossActualsByKey = {}
  let samples = 0
  for (let i = 1; i < output.length; i += 3) {
    const key = keys[output[i]!]
    const tokensToKill = output[i + 1]!
    const sampleCount = output[i + 2]!
    samples += sampleCount
    if (
      !key ||
      Object.hasOwn(result, key.bossKey) ||
      !Number.isFinite(tokensToKill) ||
      tokensToKill <= 0 ||
      !Number.isInteger(sampleCount) ||
      sampleCount <= 0 ||
      samples > hits
    )
      return null
    result[key.bossKey] = { season: key.season, tokensToKill, sampleCount }
  }
  return result
}

function classifyKill(row: {
  damageDealt: number
  remainingHp: number
  maxHp: number | null
}): 'non_kill' | 'one_shot' | 'sweep' {
  if (row.remainingHp > 0) return 'non_kill'
  if (row.maxHp !== null && row.maxHp > 0 && row.damageDealt < row.maxHp) {
    return 'sweep'
  }
  return 'one_shot'
}

/** Primes resolve their main through the rotation (targets key on the main). Sweep kills are excluded. */
export async function getGuildPerBossActualTokens(
  guildCode: string
): Promise<PerBossActualsByKey> {
  if (!guildCode) return {}

  try {
    const supabase = await db()
    const bossHpData = await getAllBossHp(guildCode)
    const hpTable = (bossHpData?.byBossName ?? {}) as Record<string, number>
    const primeHpTable = (bossHpData?.primes ?? {}) as Record<string, number>

    const configBySeason = new Map<
      number,
      ReturnType<typeof getSeasonConfigById>
    >()
    const rotationLength = SEASON_ROTATION.length || 5

    const resolveMainBossType = (
      season: string | null,
      rarity: 'Legendary' | 'Mythic',
      setOneIndexed: number,
      encounterId: number,
      rowName: string
    ): string | null => {
      if (encounterId === 0) return rowName

      const seasonNum = parseInt(season ?? '', 10)
      if (!Number.isFinite(seasonNum)) return null
      if (!configBySeason.has(seasonNum)) {
        const capturedConfig = getSeasonConfigForSeasonNumber(seasonNum)
        if (capturedConfig) {
          configBySeason.set(seasonNum, capturedConfig)
        } else {
          const rotationIndex =
            (((seasonNum + SEASON_NUMBER_OFFSET + ROTATION_INDEX_OFFSET - 1) %
              rotationLength) +
              rotationLength) %
            rotationLength
          const configId = SEASON_ROTATION[rotationIndex]
          if (!configId) return null
          configBySeason.set(seasonNum, getSeasonConfigById(configId))
        }
      }

      const config = configBySeason.get(seasonNum)
      const match = config?.bosses.find(
        (boss) =>
          boss.rarity === rarity &&
          boss.set + 1 === setOneIndexed &&
          boss.encounter_id === encounterId
      )
      return match?.boss_type ?? null
    }

    const lookupBossHp = (name: string, level: string): number => {
      const candidates = [
        `${name}_${level}`,
        name,
        name.toLowerCase(),
        name.replace(/\s+/g, ''),
        name.replace(/\s+/g, '').toLowerCase(),
        `${name.replace(/\s+/g, '')}_${level}`,
        `${name.replace(/\s+/g, '').toLowerCase()}_${level}`
      ]
      for (const candidate of candidates) {
        const hp = hpTable[candidate] ?? 0
        if (hp > 0) {
          return hp
        }
      }

      const normalizedName = name.replace(/\s+/g, '').toLowerCase()
      for (const key of Object.keys(hpTable)) {
        if (!key.endsWith(`_${level}`)) continue
        const stem = key.slice(0, -`_${level}`.length).toLowerCase()
        if (
          normalizedName.startsWith(stem) ||
          stem.startsWith(normalizedName)
        ) {
          const hp = hpTable[key] ?? 0
          if (hp > 0) return hp
        }
      }
      for (const key of Object.keys(hpTable)) {
        if (key.includes('_')) continue
        const normalizedKey = key.toLowerCase()
        if (
          normalizedName.startsWith(normalizedKey) ||
          normalizedKey.startsWith(normalizedName)
        ) {
          const hp = hpTable[key] ?? 0
          if (hp > 0) return hp
        }
      }
      return 0
    }

    const { data } = await buildBattleRowsQuery<DamageRow>(supabase, {
      select:
        'Name, set, encounterId, damageDealt, remainingHp, maxHp, Season, rarity',
      scope: { guild: guildCode },
      rarities: ['Legendary', 'Mythic'],
      encounters: 'main-and-primes'
    })
    const damageRows = (data as DamageRow[] | null) ?? []

    const resolveBoss = (row: DamageRow) => {
      if (!row.Name || !row.Season) return null
      const rarity = row.rarity === 'Mythic' ? 'Mythic' : 'Legendary'
      const encounterId =
        typeof row.encounterId === 'number' ? row.encounterId : 0
      if (encounterId < 0 || encounterId > 2) return null

      const setOneIndexed = (row.set ?? 0) + 1
      const mainBossType = resolveMainBossType(
        row.Season,
        rarity,
        setOneIndexed,
        encounterId,
        row.Name
      )
      if (!mainBossType) return null

      const bossKey = `${mainBossType}__${rarity}__${setOneIndexed}__${encounterId}`
      const level = `${rarity === 'Mythic' ? 'M' : 'L'}${setOneIndexed}`
      const bossHp =
        encounterId === 0
          ? lookupBossHp(mainBossType, level)
          : lookupPrimeBossHp(
              mainBossType,
              level,
              primeHpTable,
              encounterId as 1 | 2
            )
      if (bossHp <= 0) return null
      return { bossKey, bossHp }
    }

    if (
      damageRows.length >= 1024 &&
      damageRows.length <= 10000 &&
      (await initNodeSolver())
    ) {
      const batch = plannerBatch('boss_actuals')
      if (batch) {
        const actuals = batchActuals(damageRows, resolveBoss, batch)
        if (actuals) return actuals
      }
    }

    const mostRecentSeasonByKey: Record<string, string> = {}
    const resolvedRows = damageRows
      .map((row) => {
        const boss = resolveBoss(row)
        if (!boss || !row.Season) return null
        const { bossKey, bossHp } = boss
        if (!mostRecentSeasonByKey[bossKey]) {
          mostRecentSeasonByKey[bossKey] = row.Season
        }

        return { row, bossKey, season: row.Season, bossHp }
      })
      .filter((row): row is NonNullable<typeof row> => row !== null)

    interface Agg {
      bossKey: string
      season: string
      bossHp: number
      totalDamage: number
      totalAttacks: number
    }
    const aggByKey = new Map<string, Agg>()

    resolvedRows.forEach(({ row, bossKey, season, bossHp }) => {
      if (season !== mostRecentSeasonByKey[bossKey]) return
      const klass = classifyKill({
        damageDealt: row.damageDealt ?? 0,
        remainingHp: row.remainingHp ?? 0,
        maxHp: row.maxHp ?? null
      })
      if (klass === 'sweep') return

      let agg = aggByKey.get(bossKey)
      if (!agg) {
        agg = {
          bossKey,
          season,
          bossHp,
          totalDamage: 0,
          totalAttacks: 0
        }
        aggByKey.set(bossKey, agg)
      }
      agg.totalDamage += row.damageDealt ?? 0
      agg.totalAttacks += 1
    })

    const result: PerBossActualsByKey = {}
    aggByKey.forEach((agg) => {
      if (agg.totalAttacks <= 0 || agg.totalDamage <= 0) return
      const guildAvgDamage = agg.totalDamage / agg.totalAttacks
      const tokensToKill = agg.bossHp / guildAvgDamage
      if (!Number.isFinite(tokensToKill) || tokensToKill <= 0) return
      result[agg.bossKey] = {
        season: agg.season,
        tokensToKill,
        sampleCount: agg.totalAttacks
      }
    })
    return result
  } catch (err) {
    logger.error(
      { guildCode, error: err },
      'getGuildPerBossActualTokens failed'
    )
    return {}
  }
}
