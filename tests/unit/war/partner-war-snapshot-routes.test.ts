import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const KEY = 'existing-partner-meta-key'
const BASE = 'http://localhost/api/wars/partner/v1'

type Handler = (req: NextRequest) => Promise<Response>

interface MatchRow {
  id: string
  war_id: string
  guild_code: string
  war_season: number | null
  war_status: string
  war_start_date: string | null
  battlefield_level: number | null
  war_number: number | string | null
}

interface BattleRow {
  id: string
  zone_id: string | null
  attempt_number: number | null
  attempt_result: string | null
  score_earned: number | null
  attempt_debuff: number | null
  zone_type: string | null
  buffs: unknown
  attacker_units_json: unknown
  defender_units_json: unknown
  attacker_mow: string | null
  defender_mow: string | null
  guild_war_matches: {
    id: string
    war_season: number
    battlefield_level: number | null
  }
  guild_war_zones: { board_id: string | null } | null
  // Synthetic PII fields to prove sanitizer strips anything unexpected
  guild_code?: string
  war_id?: string
  attacker_player_name?: string
  attempt_start_time?: string
}

interface ConflictRow {
  war_id: string
  zone_row_id: string
}

interface FakeDbState {
  matches: MatchRow[]
  battles: BattleRow[]
  conflicts: ConflictRow[]
  failTable?: string
  conflictsError?: { code?: string; message: string }
}

function createFakeSupabase(state: FakeDbState) {
  const from = vi.fn((table: string) => {
    const filters: Array<[string, unknown]> = []
    let countMode: 'exact' | undefined
    let headOnly = false
    let rangeBounds: [number, number] | null = null

    const builder: Record<string, unknown> = {
      select(_columns: string, opts?: { count?: 'exact'; head?: boolean }) {
        countMode = opts?.count
        headOnly = Boolean(opts?.head)
        return builder
      },
      eq(col: string, val: unknown) {
        filters.push([`eq:${col}`, val])
        return builder
      },
      gt(col: string, val: unknown) {
        filters.push([`gt:${col}`, val])
        return builder
      },
      gte(col: string, val: unknown) {
        filters.push([`gte:${col}`, val])
        return builder
      },
      in(col: string, vals: unknown[]) {
        filters.push([`in:${col}`, vals])
        return builder
      },
      not(col: string, op: string, val: unknown) {
        filters.push([`not:${col}:${op}`, val])
        return builder
      },
      order(col: string, opts?: { ascending?: boolean }) {
        filters.push([`order:${col}`, opts?.ascending ?? true])
        return builder
      },
      range(fromIdx: number, toIdx: number) {
        rangeBounds = [fromIdx, toIdx]
        return builder
      },
      then(resolve: (val: unknown) => void, reject?: (err: unknown) => void) {
        Promise.resolve()
          .then(() => {
            if (state.failTable === table) {
              return {
                data: null,
                count: null,
                error: { message: `boom on ${table}` }
              }
            }

            if (table === 'guild_war_matches') {
              let rows = [...state.matches]
              for (const [op, val] of filters) {
                if (op === 'eq:war_status')
                  rows = rows.filter((r) => r.war_status === val)
                if (op === 'gt:war_season')
                  rows = rows.filter(
                    (r) =>
                      r.war_season !== null && r.war_season > (val as number)
                  )
                if (op === 'gte:war_start_date')
                  rows = rows.filter(
                    (r) =>
                      r.war_start_date !== null &&
                      r.war_start_date >= (val as string)
                  )
                if (op === 'not:war_season:is' && val === null)
                  rows = rows.filter((r) => r.war_season !== null)
              }
              rows.sort(
                (a, b) =>
                  (b.war_season ?? 0) - (a.war_season ?? 0) ||
                  a.war_id.localeCompare(b.war_id) ||
                  a.guild_code.localeCompare(b.guild_code)
              )
              const sliced = rangeBounds
                ? rows.slice(rangeBounds[0], rangeBounds[1] + 1)
                : rows
              return { data: sliced, count: rows.length, error: null }
            }

            if (table === 'guild_war_battles') {
              let rows = [...state.battles]
              for (const [op, val] of filters) {
                if (op === 'eq:guild_war_matches.id') {
                  rows = rows.filter((r) => r.guild_war_matches.id === val)
                }
                if (op === 'eq:guild_war_matches.war_status') {
                  const allowed = new Set(
                    state.matches
                      .filter((m) => m.war_status === val)
                      .map((m) => m.id)
                  )
                  rows = rows.filter((r) => allowed.has(r.guild_war_matches.id))
                }
                if (op === 'eq:guild_war_matches.war_season') {
                  rows = rows.filter(
                    (r) => r.guild_war_matches.war_season === val
                  )
                }
                if (op === 'eq:guild_war_matches.battlefield_level') {
                  rows = rows.filter(
                    (r) => r.guild_war_matches.battlefield_level === val
                  )
                }
                if (op === 'not:guild_war_matches.id:in') {
                  const excluded = new Set(
                    String(val)
                      .replace(/^\(|\)$/g, '')
                      .split(',')
                      .filter(Boolean)
                  )
                  rows = rows.filter(
                    (r) => !excluded.has(r.guild_war_matches.id)
                  )
                }
              }
              rows.sort((a, b) => a.id.localeCompare(b.id))
              const total = rows.length
              if (!headOnly && rangeBounds && rangeBounds[0] >= total) {
                return {
                  data: null,
                  count: null,
                  error: {
                    code: 'PGRST103',
                    message: 'Requested range not satisfiable'
                  }
                }
              }
              const sliced = headOnly
                ? null
                : rangeBounds
                  ? rows.slice(rangeBounds[0], rangeBounds[1] + 1)
                  : rows
              return {
                data: sliced,
                count: countMode === 'exact' ? total : null,
                error: null
              }
            }

            if (table === 'guild_war_layout_conflicts') {
              if (state.conflictsError) {
                return { data: null, count: null, error: state.conflictsError }
              }
              let rows = [...state.conflicts]
              for (const [op, val] of filters) {
                if (op === 'in:war_id') {
                  const allowed = new Set(val as string[])
                  rows = rows.filter((r) => allowed.has(r.war_id))
                }
              }
              const sliced = rangeBounds
                ? rows.slice(rangeBounds[0], rangeBounds[1] + 1)
                : rows
              return { data: sliced, count: rows.length, error: null }
            }

            return { data: [], count: 0, error: null }
          })
          .then(resolve, reject)
      }
    }

    return builder
  })

  return { from }
}

function buildDefaultState(): FakeDbState {
  const recentIso = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString()
  const staleIso = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString()

  return {
    matches: [
      // Season 400: far-future calendar season with ONLY completed matches and NO active rows
      // (simulates a gap between war rounds — must still be excluded by calendar completion check)
      {
        id: 'm-400-c',
        war_id: 'w-400-1',
        guild_code: 'ALPHA',
        war_season: 400,
        war_status: 'completed',
        war_start_date: recentIso,
        battlefield_level: 5,
        war_number: 1
      },
      // Season 29: completed with civil-war mirror (w-29-1 observed by ALPHA and BETA)
      {
        id: 'm-29-1a',
        war_id: 'w-29-1',
        guild_code: 'ALPHA',
        war_season: 29,
        war_status: 'completed',
        war_start_date: staleIso,
        battlefield_level: 5,
        war_number: 2
      },
      {
        id: 'm-29-1b',
        war_id: 'w-29-1',
        guild_code: 'BETA',
        war_season: 29,
        war_status: 'completed',
        war_start_date: staleIso,
        battlefield_level: 5,
        war_number: 2
      },
      {
        id: 'm-29-2',
        war_id: 'w-29-2',
        guild_code: 'GAMMA',
        war_season: 29,
        war_status: 'completed',
        war_start_date: staleIso,
        battlefield_level: 3,
        war_number: '6'
      },
      // Season 26: completed + mirror where ALPHA has 0 battles and BETA has 1 battle,
      // plus one stale orphaned active match from 90 days ago
      {
        id: 'm-26-1a',
        war_id: 'w-26-1',
        guild_code: 'ALPHA',
        war_season: 26,
        war_status: 'completed',
        war_start_date: staleIso,
        battlefield_level: 4,
        war_number: 1
      },
      {
        id: 'm-26-1b',
        war_id: 'w-26-1',
        guild_code: 'BETA',
        war_season: 26,
        war_status: 'completed',
        war_start_date: staleIso,
        battlefield_level: 4,
        war_number: 1
      },
      {
        id: 'm-26-stale',
        war_id: 'w-26-stale',
        guild_code: 'DELTA',
        war_season: 26,
        war_status: 'active',
        war_start_date: staleIso,
        battlefield_level: 4,
        war_number: 2
      }
    ],
    battles: [
      // S400 battle — must remain hidden because season 400 has not ended on the calendar
      {
        id: '00000000-0000-0000-0000-000000000000',
        zone_id: null,
        attempt_number: 1,
        attempt_result: 'win',
        score_earned: 1000,
        attempt_debuff: 0,
        zone_type: 'HQ',
        buffs: [],
        attacker_units_json: [{ unitId: 'ultraCalgar', rank: 12 }],
        defender_units_json: [{ unitId: 'blackObliterator', rank: 10 }],
        attacker_mow: null,
        defender_mow: null,
        guild_war_matches: {
          id: 'm-400-c',
          war_season: 400,
          battlefield_level: 5
        },
        guild_war_zones: null
      },
      // S29 Battle 1: clean capture on clean zone board (unique rare battle — must NOT be dropped)
      {
        id: '00000000-0000-0000-0000-000000000001',
        zone_id: 'z-clean',
        attempt_number: 1,
        attempt_result: 'win',
        score_earned: 1000,
        attempt_debuff: 0,
        zone_type: 'Armoury',
        buffs: [
          { scope: 'Global', abilityId: 'EnvDefenderHealthBuff2' },
          { scope: 'bad scope', abilityId: 'should-drop' }
        ],
        attacker_units_json: [
          {
            unitId: 'ultraCalgar',
            rank: 12,
            progressionIndex: 11,
            remainingHPAfter: 1200,
            playerName: 'secret-player-name'
          },
          {
            unitId: 'adeptCanoness',
            rank: 9,
            xpLevel: 40,
            starLevel: 5,
            progressionIndex: 8,
            activeAbilityLevel: 35,
            passiveAbilityLevel: 34
          }
        ],
        defender_units_json: [
          {
            unitId: 'blackObliterator',
            rank: 10,
            progressionIndex: 9,
            startHPBefore: 1800,
            remainingHPBefore: 1800,
            startHPAfter: 1800,
            remainingHPAfter: 0
          }
        ],
        attacker_mow: 'tyranBiovore',
        defender_mow: 'astraOrdnanceBattery',
        guild_war_matches: {
          id: 'm-29-1a',
          war_season: 29,
          battlefield_level: 5
        },
        guild_war_zones: { board_id: 'C1_15' },
        guild_code: 'SECRET_GUILD',
        war_id: 'secret-war-id',
        attacker_player_name: 'SecretUser',
        attempt_start_time: '2026-12-01T10:00:00Z'
      },
      // S29 Duplicate mirror copy from BETA (fewer battles than ALPHA -> excluded)
      {
        id: '00000000-0000-0000-0000-000000000002',
        zone_id: 'z-mirror',
        attempt_number: 1,
        attempt_result: 'win',
        score_earned: 1000,
        attempt_debuff: 0,
        zone_type: 'Armoury',
        buffs: [],
        attacker_units_json: [{ unitId: 'ultraCalgar', rank: 12 }],
        defender_units_json: [{ unitId: 'blackObliterator', rank: 10 }],
        attacker_mow: 'tyranBiovore',
        defender_mow: 'astraOrdnanceBattery',
        guild_war_matches: {
          id: 'm-29-1b',
          war_season: 29,
          battlefield_level: 5
        },
        guild_war_zones: { board_id: 'C1_15' }
      },
      // S29 Battle 2: attempt_result='win' but defender survived -> no_capture; board conflicted -> unknown
      {
        id: '00000000-0000-0000-0000-000000000003',
        zone_id: 'z-conflict',
        attempt_number: 2,
        attempt_result: 'win',
        score_earned: 620,
        attempt_debuff: 1,
        zone_type: 'Trenches2',
        buffs: null,
        attacker_units_json: [{ unitId: 'bloodDante', rank: 11 }],
        defender_units_json: [
          {
            unitId: 'spaceWulfen',
            rank: 9,
            remainingHPAfter: 412
          }
        ],
        attacker_mow: null,
        defender_mow: null,
        guild_war_matches: {
          id: 'm-29-1a',
          war_season: 29,
          battlefield_level: 5
        },
        guild_war_zones: { board_id: 'PVP_desert_10' }
      },
      // S29 Battle 3: failed/0-unit hit on battlefield 3 -> loss => no_capture, empty attacker allowed
      {
        id: '00000000-0000-0000-0000-000000000004',
        zone_id: null,
        attempt_number: 3,
        attempt_result: 'loss',
        score_earned: 0,
        attempt_debuff: null,
        zone_type: 'HQ',
        buffs: [],
        attacker_units_json: [],
        defender_units_json: [{ unitId: 'eldarMauganRa', rank: 9 }],
        attacker_mow: null,
        defender_mow: null,
        guild_war_matches: {
          id: 'm-29-2',
          war_season: 29,
          battlefield_level: 3
        },
        guild_war_zones: null
      },
      // S26 Battle 1: attached ONLY to BETA mirror (ALPHA has 0 battles) -> BETA must be chosen as canonical
      {
        id: '00000000-0000-0000-0000-000000000005',
        zone_id: null,
        attempt_number: 1,
        attempt_result: 'win',
        score_earned: 900,
        attempt_debuff: null,
        zone_type: 'Bunker1',
        buffs: [],
        attacker_units_json: [{ unitId: 'ultraCalgar', rank: 11 }],
        defender_units_json: [{ unitId: 'tauCrisis', rank: 9 }],
        attacker_mow: null,
        defender_mow: null,
        guild_war_matches: {
          id: 'm-26-1b',
          war_season: 26,
          battlefield_level: 4
        },
        guild_war_zones: null
      }
    ],
    conflicts: [{ war_id: 'w-29-1', zone_row_id: 'z-conflict' }]
  }
}

describe('partner war completed-season export and attempts routes', () => {
  let state: FakeDbState
  let fakeDb: ReturnType<typeof createFakeSupabase>
  let exportsRoute: Handler
  let attemptsRoute: Handler

  beforeEach(async () => {
    vi.resetModules()
    state = buildDefaultState()
    fakeDb = createFakeSupabase(state)
    vi.doMock('@/app/lib/db', () => ({ serviceDb: () => fakeDb }))
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn()
    }
    vi.doMock('@/app/lib/logging', async (importOriginal) => ({
      ...(await importOriginal<typeof import('@/app/lib/logging')>()),
      createComponentLogger: () => logger
    }))
    vi.stubEnv('PARTNER_WAR_META_API_KEY', KEY)

    exportsRoute = (await import('@/app/api/wars/partner/v1/exports/route')).GET
    attemptsRoute = (await import('@/app/api/wars/partner/v1/attempts/route'))
      .GET
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  const get = (path: string, auth: string | null = `Bearer ${KEY}`) =>
    new NextRequest(`${BASE}${path}`, {
      headers: auth ? { authorization: auth } : {}
    })

  it('authenticates with the existing PARTNER_WAR_META_API_KEY and fails closed without it', async () => {
    expect((await exportsRoute(get('/exports', null))).status).toBe(401)
    expect((await attemptsRoute(get('/attempts?season=29', null))).status).toBe(
      401
    )
    expect((await exportsRoute(get('/exports', 'Bearer wrong'))).status).toBe(
      401
    )
    expect(fakeDb.from).not.toHaveBeenCalled()

    vi.stubEnv('PARTNER_WAR_META_API_KEY', '')
    expect((await exportsRoute(get('/exports', 'Bearer '))).status).toBe(500)
    expect(
      (await attemptsRoute(get('/attempts?season=29', 'Bearer '))).status
    ).toBe(500)
    expect(fakeDb.from).not.toHaveBeenCalled()
  })

  it('lists completed seasons with populated-mirror dedup, excluding unfinished calendar seasons even with no active rows', async () => {
    const res = await exportsRoute(get('/exports'))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(await res.json()).toEqual({
      schemaVersion: 2,
      exports: [
        {
          season: 29,
          schemaVersion: 2,
          wars: 2,
          totalAttempts: 3,
          battlefieldLevels: [3, 5]
        },
        {
          season: 26,
          schemaVersion: 2,
          wars: 1,
          totalAttempts: 1,
          battlefieldLevels: [4]
        }
      ]
    })
  })

  it('paginates full anonymized attempts with no >=5 floor, strips PII, derives outcomes and hides conflicted boards', async () => {
    const first = await attemptsRoute(get('/attempts?season=29&limit=2'))
    expect(first.status).toBe(200)
    expect(first.headers.get('cache-control')).toBe('private, no-store')
    const firstBody = await first.json()

    const serialized = JSON.stringify(firstBody)
    expect(serialized).not.toMatch(
      /SECRET_GUILD|secret-war-id|SecretUser|secret-player-name|2026-12-01|should-drop|m-29-|z-clean|z-conflict/
    )

    expect(firstBody).toEqual({
      schemaVersion: 2,
      season: 29,
      totalAttempts: 3,
      offset: 0,
      limit: 2,
      nextOffset: 2,
      attempts: [
        {
          warRound: 2,
          battlefieldLevel: 5,
          zoneType: 'Armoury',
          board: { id: 'C1_15', evidence: 'retained_zone_board' },
          attacker: [
            {
              id: 'adeptCanoness',
              rank: 9,
              xpLevel: 40,
              starLevel: 5,
              progressionIndex: 8,
              activeAbilityLevel: 35,
              passiveAbilityLevel: 34,
              startHpBefore: null,
              remainingHpBefore: null,
              startHpAfter: null,
              remainingHpAfter: null
            },
            {
              id: 'ultraCalgar',
              rank: 12,
              xpLevel: null,
              starLevel: null,
              progressionIndex: 11,
              activeAbilityLevel: null,
              passiveAbilityLevel: null,
              startHpBefore: null,
              remainingHpBefore: null,
              startHpAfter: null,
              remainingHpAfter: 1200
            }
          ],
          defender: [
            {
              id: 'blackObliterator',
              rank: 10,
              xpLevel: null,
              starLevel: null,
              progressionIndex: 9,
              activeAbilityLevel: null,
              passiveAbilityLevel: null,
              startHpBefore: 1800,
              remainingHpBefore: 1800,
              startHpAfter: 1800,
              remainingHpAfter: 0
            }
          ],
          attackerMachine: 'tyranBiovore',
          defenderMachine: 'astraOrdnanceBattery',
          attempt: 1,
          attemptDebuff: 0,
          buffs: [{ scope: 'Global', abilityId: 'EnvDefenderHealthBuff2' }],
          outcome: 'capture',
          score: 1000
        },
        {
          warRound: 2,
          battlefieldLevel: 5,
          zoneType: 'Trenches2',
          board: { id: null, evidence: 'unknown' },
          attacker: [
            {
              id: 'bloodDante',
              rank: 11,
              xpLevel: null,
              starLevel: null,
              progressionIndex: null,
              activeAbilityLevel: null,
              passiveAbilityLevel: null,
              startHpBefore: null,
              remainingHpBefore: null,
              startHpAfter: null,
              remainingHpAfter: null
            }
          ],
          defender: [
            {
              id: 'spaceWulfen',
              rank: 9,
              xpLevel: null,
              starLevel: null,
              progressionIndex: null,
              activeAbilityLevel: null,
              passiveAbilityLevel: null,
              startHpBefore: null,
              remainingHpBefore: null,
              startHpAfter: null,
              remainingHpAfter: 412
            }
          ],
          attackerMachine: null,
          defenderMachine: null,
          attempt: 2,
          attemptDebuff: 1,
          buffs: [],
          outcome: 'no_capture',
          score: 620
        }
      ]
    })

    const second = await attemptsRoute(
      get('/attempts?season=29&offset=2&limit=2')
    )
    expect(second.status).toBe(200)
    expect(await second.json()).toMatchObject({
      season: 29,
      totalAttempts: 3,
      offset: 2,
      limit: 2,
      nextOffset: null,
      attempts: [
        {
          warRound: 6,
          battlefieldLevel: 3,
          zoneType: 'HQ',
          board: { id: null, evidence: 'unknown' },
          attacker: [],
          outcome: 'no_capture',
          score: 0
        }
      ]
    })

    // Past-end offset returns empty page with true season total
    const pastEnd = await attemptsRoute(
      get('/attempts?season=29&offset=10&limit=50')
    )
    expect(pastEnd.status).toBe(200)
    expect(await pastEnd.json()).toEqual({
      schemaVersion: 2,
      season: 29,
      totalAttempts: 3,
      offset: 10,
      limit: 50,
      nextOffset: null,
      attempts: []
    })

    // Past-end filtered offset preserves the true filtered totalAttempts (1, not 0)
    const filteredPastEnd = await attemptsRoute(
      get('/attempts?season=29&battlefield_level=3&offset=5&limit=50')
    )
    expect(filteredPastEnd.status).toBe(200)
    expect(await filteredPastEnd.json()).toEqual({
      schemaVersion: 2,
      season: 29,
      totalAttempts: 1,
      offset: 5,
      limit: 50,
      nextOffset: null,
      attempts: []
    })
  })

  it('degrades gracefully when guild_war_layout_conflicts is absent, but fails closed on real conflict-query errors', async () => {
    state.conflictsError = {
      code: 'PGRST205',
      message:
        "Could not find the table 'public.guild_war_layout_conflicts' in the schema cache"
    }
    const okRes = await attemptsRoute(get('/attempts?season=29&limit=2'))
    expect(okRes.status).toBe(200)
    const okBody = await okRes.json()
    expect(okBody.attempts[0].board).toEqual({
      id: 'C1_15',
      evidence: 'retained_zone_board'
    })

    vi.resetModules()
    state.conflictsError = {
      code: '57014',
      message: 'canceling statement due to statement timeout'
    }
    attemptsRoute = (await import('@/app/api/wars/partner/v1/attempts/route'))
      .GET
    expect(
      (await attemptsRoute(get('/attempts?season=29&limit=2'))).status
    ).toBe(500)
  })

  it('supports optional battlefield_level filtering on /attempts', async () => {
    const res = await attemptsRoute(
      get('/attempts?season=29&battlefield_level=3')
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.totalAttempts).toBe(1)
    expect(body.attempts).toHaveLength(1)
    expect(body.attempts[0].battlefieldLevel).toBe(3)
  })

  it('rejects invalid parameters with 400 and unavailable or unfinished seasons with 404', async () => {
    for (const bad of [
      '/attempts',
      '/attempts?season=0',
      '/attempts?season=abc',
      '/attempts?season=29&limit=501',
      '/attempts?season=29&limit=0',
      '/attempts?season=29&offset=-1',
      '/attempts?season=29&battlefield_level=6'
    ]) {
      expect((await attemptsRoute(get(bad))).status, bad).toBe(400)
    }

    // Unfinished calendar season 400 (no active rows) and nonexistent season 99 both return 404
    expect((await attemptsRoute(get('/attempts?season=400'))).status).toBe(404)
    expect((await attemptsRoute(get('/attempts?season=99'))).status).toBe(404)
  })

  it('reports database failures as 500 instead of empty exports or attempts', async () => {
    state.failTable = 'guild_war_matches'
    expect((await exportsRoute(get('/exports'))).status).toBe(500)
    expect((await attemptsRoute(get('/attempts?season=29'))).status).toBe(500)
  })
})
