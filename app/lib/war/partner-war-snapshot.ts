import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { z } from 'zod'
import { GAME_DATA_ROOT } from '@/app/lib/data/game-data-root'
import { getUnitCatalog } from '@/app/lib/player/unit-catalog'

const MAX_BYTES = 32 * 1024 * 1024
const MAX_ROWS = 50_000
const catalogId = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,127}$/)
const unitId = catalogId
const knownNumber = z.number().int().min(0).max(255).nullable()
const hero = z
  .object({
    id: unitId,
    rank: knownNumber,
    xpLevel: knownNumber,
    starLevel: knownNumber,
    progressionIndex: knownNumber,
    activeAbilityLevel: knownNumber,
    passiveAbilityLevel: knownNumber
  })
  .strict()
const team = z.array(hero).min(1).max(5)
const board = z.discriminatedUnion('evidence', [
  z.object({ evidence: z.literal('unknown'), id: z.null() }).strict(),
  z.object({ evidence: z.literal('event_snapshot'), id: catalogId }).strict(),
  z
    .object({ evidence: z.literal('retained_zone_board'), id: catalogId })
    .strict()
])
const rowSchema = z
  .object({
    warRound: z.number().int().min(1).max(6).nullable(),
    battlefieldLevel: z.number().int().min(1).max(5).nullable(),
    board,
    attacker: team,
    defender: team,
    attackerMachine: unitId.nullable(),
    defenderMachine: unitId.nullable(),
    attempt: z.number().int().min(1).max(255).nullable(),
    outcome: z.enum(['capture', 'no_capture', 'unknown']),
    score: z.number().int().min(0).max(1_000_000).nullable()
  })
  .strict()
const snapshotSchema = z
  .object({
    version: z.literal(2),
    season: z.number().int().min(1).max(1000),
    rows: z.array(rowSchema).min(1).max(MAX_ROWS)
  })
  .strict()

function coverage(rows: z.infer<typeof rowSchema>[]) {
  return {
    totalAttempts: rows.length,
    knownWarRound: rows.filter((r) => r.warRound !== null).length,
    eventBoard: rows.filter((r) => r.board.evidence === 'event_snapshot')
      .length,
    retainedBoard: rows.filter(
      (r) => r.board.evidence === 'retained_zone_board'
    ).length,
    knownBattlefield: rows.filter((r) => r.battlefieldLevel !== null).length,
    knownOutcome: rows.filter((r) => r.outcome !== 'unknown').length,
    heroProgression: Object.fromEntries(
      (['attacker', 'defender'] as const).map((side) => {
        const heroes = rows.flatMap((r) => r[side])
        return [
          side,
          {
            observedHeroes: heroes.length,
            rank: heroes.filter((h) => h.rank !== null).length,
            xpLevel: heroes.filter((h) => h.xpLevel !== null).length,
            stars: heroes.filter((h) => h.starLevel !== null).length,
            progression: heroes.filter((h) => h.progressionIndex !== null)
              .length,
            bothAbilityLevels: heroes.filter(
              (h) =>
                h.activeAbilityLevel !== null && h.passiveAbilityLevel !== null
            ).length
          }
        ]
      })
    ),
    equipment: 'not_in_export_schema'
  }
}

async function readSnapshot(path: string, expectedDigest: string) {
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  )
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_BYTES)
      throw new Error('Invalid snapshot file')
    const buffer = Buffer.alloc(stat.size + 1)
    let offset = 0
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(
        buffer,
        offset,
        buffer.length - offset,
        offset
      )
      if (!bytesRead) break
      offset += bytesRead
    }
    if (offset !== stat.size) throw new Error('Snapshot changed during read')
    const bytes = buffer.subarray(0, offset)
    if (createHash('sha256').update(bytes).digest('hex') !== expectedDigest)
      throw new Error('Snapshot digest mismatch')
    const snapshot = snapshotSchema.parse(JSON.parse(bytes.toString('utf8')))
    const { nativeIds } = await getUnitCatalog(GAME_DATA_ROOT)
    const support = new Map<string, number>()
    for (const row of snapshot.rows) {
      const ids = [
        ...row.attacker.map(({ id }) => id),
        ...row.defender.map(({ id }) => id),
        row.attackerMachine,
        row.defenderMachine
      ]
      if (ids.some((id) => id !== null && !nativeIds?.has(id))) {
        throw new Error('Snapshot contains an unknown unit')
      }
      const key = JSON.stringify(row)
      support.set(key, (support.get(key) ?? 0) + 1)
    }
    if ([...support.values()].some((count) => count < 5)) {
      throw new Error('Snapshot contains a below-floor sample')
    }
    return {
      rows: snapshot.rows,
      metadata: {
        schemaVersion: snapshot.version,
        snapshot: expectedDigest,
        season: snapshot.season,
        coverage: coverage(snapshot.rows)
      }
    }
  } finally {
    await file.close()
  }
}
let cached:
  | { path: string; hash: string; value: ReturnType<typeof readSnapshot> }
  | undefined

export function loadPartnerWarSnapshot() {
  const path = process.env.PARTNER_WAR_SNAPSHOT_PATH
  const hash = process.env.PARTNER_WAR_SNAPSHOT_SHA256
  if (!path || !isAbsolute(path) || !hash || !/^[a-f0-9]{64}$/.test(hash))
    return
  if (cached?.path === path && cached.hash === hash) return cached.value
  const value = readSnapshot(path, hash).catch((error: unknown) => {
    if (cached?.value === value) cached = undefined
    throw error
  })
  cached = { path, hash, value }
  return value
}
