// The daily cron re-reads the same library, so running it again must change nothing.
import { describe, expect, it, vi } from 'vitest'
import {
  ingestExternalReplays,
  type ExternalIngestOptions
} from '@/app/lib/guild-ops/replay-external-ingest'
import type { ExternalReplayCandidate } from '@/app/lib/guild-ops/replay-external-sources'

const YT = 'AAAAAAAAAA1'
const RAID = 'a'.repeat(64)
const raidUrl = (hash: string) =>
  `https://tacticus-raidman.com/public/replays/${hash}`

function youtube(
  id = YT,
  overrides: Partial<ExternalReplayCandidate> = {}
): ExternalReplayCandidate {
  return {
    sourceSystem: 'terminus-maximus',
    externalKey: `youtube:${id}`,
    externalVideoId: id,
    sourceLibraries: [],
    videoUrl: `https://www.youtube.com/watch?v=${id}`,
    title: 'Szarekh M2 2.94M',
    bossId: 'silent-king',
    boardId: 'GB_SK_03',
    mapNumber: '03',
    encounterRole: 'boss',
    season: '100',
    tier: 'M2',
    damage: 2940000,
    units: ['Laviscus', 'Kariel'],
    creator: 'Example creator',
    metaTeamName: 'Laviscus',
    publishedAt: '2026-07-01T00:00:00.000Z',
    dateBasis: 'upload',
    parseFlags: { missing: [] },
    ...overrides
  }
}

const raidman = (
  hash = RAID,
  overrides: Partial<ExternalReplayCandidate> = {}
) =>
  youtube('unused', {
    externalKey: `raidman:${hash}`,
    externalVideoId: null,
    sourceLibraries: ['public-library'],
    videoUrl: raidUrl(hash),
    dateBasis: 'battle',
    ...overrides
  })

type Row = Record<string, unknown> & { id: string }
type Table = 'replay_ingest_queue' | 'boss_playbook_replays' | 'meta_teams'

/**
 * In-memory tables behind the PostgREST calls the ingest makes. It enforces the
 * two unique keys the migration adds and pages like the real API, so a second
 * run sees exactly what the first one wrote.
 */
function memoryDb(
  seed: { queue?: Partial<Row>[]; published?: Partial<Row>[] } = {},
  options: { pageSize?: number; failOn?: (op: string) => boolean } = {}
) {
  let nextId = 1
  const withId = (row: Partial<Row>): Row => ({
    ...row,
    id: row.id ?? `row-${String(nextId++).padStart(5, '0')}`
  })
  const tables: Record<Table, Row[]> = {
    replay_ingest_queue: (seed.queue ?? []).map(withId),
    boss_playbook_replays: (seed.published ?? []).map(withId),
    meta_teams: []
  }
  const requests: string[] = []

  const from = (table: Table) => {
    const rows = tables[table]
    const begin = (op: string) => {
      requests.push(`${op} ${table}`)
      return options.failOn?.(`${op} ${table}`)
        ? { message: `${op} ${table} refused` }
        : null
    }
    return {
      select() {
        let found = [...rows]
        const query = {
          or: () => {
            found = found.filter(
              (row) => row.external_key || row.external_video_id
            )
            return query
          },
          in: (column: string, values: unknown[]) => {
            found = found.filter((row) => values.includes(row[column]))
            return query
          },
          eq: () => query,
          order: () => {
            found.sort((a, b) => a.id.localeCompare(b.id))
            return query
          },
          range: async (start: number, end: number) => {
            const error = begin('read')
            const stop = Math.min(end + 1, start + (options.pageSize ?? 1000))
            return {
              data: error ? null : found.slice(start, stop),
              count: found.length,
              error
            }
          },
          data: found,
          error: null
        }
        return query
      },
      insert(input: Partial<Row>[]) {
        const error = begin('insert')
        const taken = new Set(rows.map((row) => row.external_key))
        if (!error && input.some((row) => taken.has(row.external_key))) {
          throw new Error('unique violation: published external_key')
        }
        const added = error ? [] : input.map(withId)
        rows.push(...added)
        return { select: async () => ({ data: error ? null : added, error }) }
      },
      async upsert(
        input: Partial<Row>[],
        {
          onConflict,
          ignoreDuplicates
        }: { onConflict: string; ignoreDuplicates?: boolean }
      ) {
        const error = begin('upsert')
        if (error) return { error }
        expect(onConflict).toBe('source_system,external_key')
        for (const row of input) {
          const current = rows.find(
            (existing) =>
              existing.source_system === row.source_system &&
              existing.external_key === row.external_key
          )
          if (!current) {
            if (
              row.external_video_id &&
              rows.some(
                (existing) =>
                  existing.source_system === row.source_system &&
                  existing.external_video_id === row.external_video_id
              )
            )
              throw new Error('unique violation: external_video_id')
            rows.push(withId(row))
          } else if (!ignoreDuplicates) Object.assign(current, row)
        }
        return { error: null }
      },
      update(patch: Partial<Row>) {
        const error = begin('update')
        let found = rows
        const chain = {
          match(row: Partial<Row>) {
            for (const column of Object.keys(row)) chain.eq(column, row[column])
            return chain
          },
          eq(column: string, value: unknown) {
            found = found.filter((row) => row[column] === value)
            return chain
          },
          then(resolve: (value: { error: unknown }) => void) {
            if (!error) for (const row of found) Object.assign(row, patch)
            resolve({ error })
          }
        }
        return chain
      }
    }
  }
  return {
    db: { from } as never,
    queue: tables.replay_ingest_queue,
    published: tables.boss_playbook_replays,
    requests
  }
}

const OPTIONS: ExternalIngestOptions = {
  apply: true,
  publishClean: true,
  visibility: 'public'
}

const waiting = (key: string, extra: Partial<Row> = {}): Partial<Row> => ({
  id: 'q1',
  source_system: 'terminus-maximus',
  external_key: key,
  external_video_id: key.startsWith('youtube:') ? key.slice(8) : null,
  review_status: 'needs_review',
  published_replay_id: null,
  boss_id: null,
  board_id: null,
  ...extra
})

describe('ingestExternalReplays', () => {
  it('publishes both hosts, each with its own link, type and date meaning', async () => {
    const { db, queue, published } = memoryDb()
    const summary = await ingestExternalReplays(
      db,
      [youtube(), raidman()],
      OPTIONS
    )

    expect(summary).toMatchObject({
      byHost: { youtube: 1, raidman: 1 },
      published: 2,
      blocked: {}
    })
    expect(published).toMatchObject([
      {
        external_key: `youtube:${YT}`,
        video_type: 'youtube',
        source_date_basis: 'upload'
      },
      {
        external_key: `raidman:${RAID}`,
        video_type: 'external',
        video_url: raidUrl(RAID),
        source_date_basis: 'battle',
        source_libraries: ['public-library'],
        source_system: 'terminus-maximus'
      }
    ])
    expect(published.every((row) => row.visibility === 'public')).toBe(true)
    expect(
      queue.map((row) => [row.review_status, row.published_replay_id])
    ).toEqual(published.map((row) => ['approved', row.id]))
    // A hash is never passed off as a YouTube id.
    expect(queue[1]!.external_video_id).toBeNull()
  })

  it('changes nothing when the same library arrives again', async () => {
    const store = memoryDb({}, { pageSize: 7 })
    const library = [
      ...Array.from({ length: 12 }, (_, i) =>
        youtube(`AAAAAAAAA${String(i).padStart(2, '0')}`)
      ),
      ...Array.from({ length: 12 }, (_, i) =>
        raidman(i.toString(16).repeat(64))
      )
    ]
    await ingestExternalReplays(store.db, library, OPTIONS)
    const before = structuredClone([store.queue, store.published])
    store.requests.length = 0

    const second = await ingestExternalReplays(store.db, library, OPTIONS)

    expect(second).toMatchObject({ alreadyQueued: 24, newCandidates: 0 })
    expect([store.queue, store.published]).toEqual(before)
    expect(store.requests.every((request) => request.startsWith('read'))).toBe(
      true
    )
  })

  it('publishes a flagged candidate and stages only what it cannot publish', async () => {
    const { db, queue, published } = memoryDb()
    const summary = await ingestExternalReplays(
      db,
      [
        youtube('AAAAAAAAAA1', { parseFlags: { missing: ['hero:Unknown'] } }),
        youtube('AAAAAAAAAA2', {
          bossId: null,
          parseFlags: { missing: ['boss-variant'] }
        })
      ],
      OPTIONS
    )

    expect(summary).toMatchObject({
      published: 1,
      staged: 1,
      blocked: { 'boss-variant': 1 }
    })
    expect(published.map((row) => row.external_key)).toEqual([
      'youtube:AAAAAAAAAA1'
    ])
    expect(queue.map((row) => row.review_status).sort()).toEqual([
      'approved',
      'needs_review'
    ])
  })

  it('neither stages nor publishes a candidate without a trusted link', async () => {
    const { db, queue, published } = memoryDb()
    const summary = await ingestExternalReplays(
      db,
      [
        raidman(RAID, {
          externalKey: null,
          parseFlags: { missing: ['source-mismatch'] }
        })
      ],
      OPTIONS
    )
    expect(summary).toMatchObject({
      byHost: { unidentified: 1 },
      blocked: { 'source-mismatch': 1 },
      newCandidates: 0
    })
    expect([...queue, ...published]).toEqual([])
  })

  it('recognises rows written before external_key existed', async () => {
    const { db, published } = memoryDb({
      queue: [
        waiting(`youtube:${YT}`, {
          external_key: null,
          review_status: 'rejected'
        })
      ]
    })
    const summary = await ingestExternalReplays(db, [youtube()], OPTIONS)
    expect(summary).toMatchObject({ alreadyQueued: 1, newCandidates: 0 })
    expect(published).toEqual([])
  })

  it.each([
    ['a short YouTube link', youtube(), `https://youtu.be/${YT}`, 'youtube'],
    ['a Raidman link', raidman(), raidUrl(RAID), 'external']
  ])(
    'skips a replay someone already added by hand as %s',
    async (_, candidate, video_url, video_type) => {
      const { db, published } = memoryDb({
        published: [{ id: 'by-hand', video_url, video_type }]
      })
      const summary = await ingestExternalReplays(db, [candidate], OPTIONS)
      expect(summary.newCandidates).toBe(0)
      expect(published).toHaveLength(1)
    }
  )

  it('finds an existing replay beyond the first page of results', async () => {
    const { db } = memoryDb(
      {
        published: Array.from({ length: 30 }, (_, i) => ({
          video_type: 'youtube',
          video_url: `https://youtu.be/AAAAAAAAA${String(i).padStart(2, '0')}`
        }))
      },
      { pageSize: 10 }
    )
    const summary = await ingestExternalReplays(
      db,
      [youtube('AAAAAAAAA29')],
      OPTIONS
    )
    expect(summary.newCandidates).toBe(0)
  })

  it('promotes a staged row that now passes, and keeps a failing one staged', async () => {
    const passing = memoryDb({ queue: [waiting(`youtube:${YT}`)] })
    expect(
      await ingestExternalReplays(passing.db, [youtube()], OPTIONS)
    ).toMatchObject({ newCandidates: 0, promoted: 1, published: 0 })
    expect(passing.queue[0]).toMatchObject({
      review_status: 'approved',
      published_replay_id: passing.published[0]!.id
    })

    const failing = memoryDb({ queue: [waiting(`youtube:${YT}`)] })
    expect(
      await ingestExternalReplays(
        failing.db,
        [youtube(YT, { bossId: null })],
        OPTIONS
      )
    ).toMatchObject({ promotable: 0, promoted: 0 })
    expect(failing.published).toEqual([])
  })

  // The replay itself is already out by then and has to be unpublished by hand.
  it('keeps the queue decision when a rejection races the import', async () => {
    const store = memoryDb(
      {},
      {
        failOn: (op) => {
          if (op === 'insert boss_playbook_replays')
            store.queue[0]!.review_status = 'rejected'
          return false
        }
      }
    )
    await ingestExternalReplays(store.db, [raidman()], OPTIONS)
    expect(store.queue[0]!.review_status).toBe('rejected')
  })

  it('never reopens a rejected row', async () => {
    const { db, queue, published } = memoryDb({
      queue: [waiting(`raidman:${RAID}`, { review_status: 'rejected' })]
    })
    await ingestExternalReplays(db, [raidman()], OPTIONS)
    expect(queue[0]!.review_status).toBe('rejected')
    expect(published).toEqual([])
  })

  it('uses the boss stored at staging only when the fresh one is lost', async () => {
    const stored = {
      boss_id: 'tervigon-gorgon',
      board_id: 'GB_04'
    }
    const lost = memoryDb({ queue: [waiting(`youtube:${YT}`, stored)] })
    await ingestExternalReplays(
      lost.db,
      [youtube(YT, { bossId: null, boardId: null })],
      OPTIONS
    )
    expect(lost.published[0]).toMatchObject({
      boss_id: 'tervigon-gorgon',
      map_id: 'GB_04'
    })

    const fresh = memoryDb({ queue: [waiting(`youtube:${YT}`, stored)] })
    await ingestExternalReplays(fresh.db, [youtube()], OPTIONS)
    expect(fresh.published[0]).toMatchObject({ boss_id: 'silent-king' })
  })

  it('links, and does not republish, what a broken run left half done', async () => {
    let broken = true
    const store = memoryDb(
      {},
      {
        failOn: (op) => {
          // The first run stages and publishes, then loses the database.
          if (!broken || store.published.length === 0) return false
          return op === 'update replay_ingest_queue'
        }
      }
    )
    const library = [youtube(), raidman()]
    await expect(
      ingestExternalReplays(store.db, library, OPTIONS)
    ).rejects.toThrow('refused')
    expect(store.published).toHaveLength(2)

    broken = false
    const summary = await ingestExternalReplays(store.db, library, OPTIONS)
    expect(summary).toMatchObject({ repaired: 2, published: 0, promoted: 0 })
    expect(store.published).toHaveLength(2)
    expect(store.queue.every((row) => row.review_status === 'approved')).toBe(
      true
    )
  })

  it.each(['replay_ingest_queue', 'boss_playbook_replays'])(
    'writes nothing when it cannot read %s',
    async (table) => {
      const store = memoryDb({}, { failOn: (op) => op === `read ${table}` })
      await expect(
        ingestExternalReplays(store.db, [youtube()], OPTIONS)
      ).rejects.toBeTruthy()
      expect([...store.queue, ...store.published]).toEqual([])
    }
  )

  it('reports without writing on a dry run', async () => {
    const { db, queue, published } = memoryDb()
    const summary = await ingestExternalReplays(db, [youtube()], {
      ...OPTIONS,
      apply: false
    })
    expect(summary).toMatchObject({
      applied: false,
      publishable: 1,
      published: 0
    })
    expect([...queue, ...published]).toEqual([])
  })

  it('only stages when publishing is off', async () => {
    const { db, queue, published } = memoryDb()
    const summary = await ingestExternalReplays(db, [youtube()], {
      ...OPTIONS,
      publishClean: false
    })
    expect(summary).toMatchObject({ publishable: 0, staged: 1 })
    expect(queue).toHaveLength(1)
    expect(published).toEqual([])
  })
})

describe('fetchTerminusCandidates', () => {
  it('surfaces an upstream non-200 rather than returning an empty library', async () => {
    // A silent empty return is how a dead scraper looks healthy.
    const { fetchTerminusCandidates } =
      await import('@/app/lib/guild-ops/replay-external-ingest')
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('nope', { status: 503 }))

    await expect(fetchTerminusCandidates()).rejects.toThrow('HTTP 503')
    spy.mockRestore()
  })

  it('gives up when the upstream never answers', async () => {
    const { fetchTerminusCandidates } =
      await import('@/app/lib/guild-ops/replay-external-ingest')
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal
          if (!signal) return
          signal.addEventListener('abort', () => reject(signal.reason))
        })
    )

    await expect(fetchTerminusCandidates({ timeoutMs: 20 })).rejects.toThrow(
      /timeout|timed out|aborted/i
    )
    expect(spy.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal)
    spy.mockRestore()
  })

  it('refuses a body larger than the cap', async () => {
    const { fetchTerminusCandidates } =
      await import('@/app/lib/guild-ops/replay-external-ingest')
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('x'.repeat(4096)))

    await expect(fetchTerminusCandidates({ maxBytes: 1024 })).rejects.toThrow(
      'body exceeds 1024 bytes'
    )
    spy.mockRestore()
  })

  it('refuses a declared content-length larger than the cap', async () => {
    const { fetchTerminusCandidates } =
      await import('@/app/lib/guild-ops/replay-external-ingest')
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response('small', {
          headers: { 'content-length': String(1024 * 1024) }
        })
    )

    await expect(fetchTerminusCandidates({ maxBytes: 1024 })).rejects.toThrow(
      'body exceeds 1024 bytes'
    )
    spy.mockRestore()
  })
})
