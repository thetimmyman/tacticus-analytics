import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET as exportsRoute } from '@/app/api/wars/partner/v1/exports/route'
import { GET as attemptsRoute } from '@/app/api/wars/partner/v1/attempts/route'

const hero = {
  id: 'adeptCanoness',
  rank: 9,
  xpLevel: 40,
  starLevel: null,
  progressionIndex: null,
  activeAbilityLevel: 32,
  passiveAbilityLevel: 33
}
const attempt = {
  warRound: 2,
  battlefieldLevel: 3,
  board: { evidence: 'event_snapshot', id: 'publicBoard1' },
  attacker: [hero],
  defender: [{ ...hero, rank: null }],
  attempt: 2,
  attackerMachine: null,
  defenderMachine: null,
  outcome: 'no_capture',
  score: 40
}
const snapshot = {
  version: 2,
  season: 29,
  rows: [
    ...Array.from({ length: 5 }, () => attempt),
    ...Array.from({ length: 5 }, () => ({
      ...attempt,
      warRound: null,
      score: 50
    }))
  ]
}

function req(query = '', key = 'snapshot-key-for-tests') {
  return new NextRequest(
    'http://localhost/api/wars/partner/v1/attempts' + query,
    {
      headers: key ? { authorization: 'Bearer ' + key } : {}
    }
  )
}

describe('partner war snapshot publication', () => {
  let folder: string
  async function publish(value: unknown) {
    const body = JSON.stringify(value)
    const digest = createHash('sha256').update(body).digest('hex')
    await writeFile(join(folder, 'snapshot.json'), body)
    vi.stubEnv('PARTNER_WAR_SNAPSHOT_SHA256', digest)
    return digest
  }
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'war-snapshot-'))
    vi.stubEnv('PARTNER_WAR_META_API_KEY', 'existing-meta-key')
    vi.stubEnv('PARTNER_WAR_SNAPSHOT_API_KEY', 'snapshot-key-for-tests')
    vi.stubEnv('PARTNER_WAR_SNAPSHOT_PATH', join(folder, 'snapshot.json'))
  })
  afterEach(async () => {
    vi.unstubAllEnvs()
    await rm(folder, { recursive: true, force: true })
  })

  it('requires a separate credential before reading the file', async () => {
    expect((await exportsRoute(req('', 'existing-meta-key'))).status).toBe(401)
    expect((await attemptsRoute(req('', ''))).status).toBe(401)
    vi.stubEnv('PARTNER_WAR_SNAPSHOT_API_KEY', 'existing-meta-key')
    expect((await exportsRoute(req('', 'existing-meta-key'))).status).toBe(503)
  })

  it('serves coverage and stable paginated rows, including failed hits and unknown fields', async () => {
    const digest = await publish(snapshot)
    const index = await exportsRoute(req())
    expect(index.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await index.json()).toMatchObject({
      exports: [
        {
          snapshot: digest,
          season: 29,
          schemaVersion: 2,
          coverage: {
            totalAttempts: 10,
            knownWarRound: 5,
            eventBoard: 10,
            heroProgression: { attacker: { rank: 10 }, defender: { rank: 0 } },
            equipment: 'not_in_export_schema'
          }
        }
      ]
    })
    const one = await attemptsRoute(req('?snapshot=' + digest + '&limit=1'))
    expect(await one.json()).toMatchObject({
      nextOffset: 1,
      attempts: [attempt]
    })
    const two = await attemptsRoute(
      req('?snapshot=' + digest + '&offset=9&limit=1')
    )
    expect(await two.json()).toMatchObject({
      nextOffset: null,
      season: 29,
      attempts: [{ score: 50, warRound: null }]
    })
    expect(
      (await attemptsRoute(req('?snapshot=' + 'a'.repeat(64)))).status
    ).toBe(404)
    expect(
      (await attemptsRoute(req('?snapshot=' + digest + '&limit=501'))).status
    ).toBe(400)
  })

  it.each([
    { ...attempt, guildId: 'sensitive-identifier' },
    { ...attempt, timestamp: 'private-time' },
    { ...attempt, warRound: 7 },
    { ...attempt, board: { ...attempt.board, raw: 'private-map-state' } },
    { ...attempt, attacker: [{ ...hero, playerName: 'private-name' }] },
    { ...attempt, attacker: [{ ...hero, id: 'NotAPublicCatalogIdentifier' }] }
  ])(
    'rejects unsanitized data rather than returning part of the file',
    async (row) => {
      const digest = await publish({
        ...snapshot,
        rows: Array.from({ length: 5 }, () => row)
      })
      const response = await attemptsRoute(req('?snapshot=' + digest))
      expect(response.status).toBe(503)
      const body = await response.json()
      expect(body).toMatchObject({
        error: { message: 'War snapshot unavailable', metadata: {} }
      })
      expect(JSON.stringify(body)).not.toMatch(
        /private-|sensitive-|NotAPublicCatalogIdentifier/
      )
    }
  )

  it('refuses an otherwise valid rare sample', async () => {
    await publish({
      ...snapshot,
      rows: [...snapshot.rows, { ...attempt, warRound: 3 }]
    })
    expect((await exportsRoute(req())).status).toBe(503)
  })

  it('refuses a changed file that does not match the authorized digest', async () => {
    await publish(snapshot)
    await writeFile(
      join(folder, 'snapshot.json'),
      JSON.stringify({ ...snapshot, season: 30 })
    )
    expect((await exportsRoute(req())).status).toBe(503)
  })
})
