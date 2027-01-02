/**
 * Scrapes live: the committed snapshot is not in the production image. Catalogs are
 * static imports because the Next.js bundle has no data/ on disk.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import playbooks from '@/data/boss-playbooks/playbooks.json'
import { GLOBAL_CONFIG, SEASON_LINEUPS } from '@/app/lib/loki/season-configs'
import {
  EXTERNAL_SNAPSHOT_USER_AGENT,
  TERMINUS_REPLAY_LIBRARY_URL,
  buildExternalNormalizationContext,
  buildExternalPublishTags,
  extractTerminusReplayLibrary,
  mergeDuplicateCandidates,
  normalizeTerminusReplay,
  publicationBlockers,
  type ExternalReplayCandidate
} from '@/app/lib/guild-ops/replay-external-sources'
import {
  externalVideoType,
  identifyExternalReplay,
  parseExternalReplayKey
} from '@/app/lib/guild-ops/external-replay-identity'
import { completeRows } from '@/app/lib/analytics/complete-rows'
import { cancelResponseBody } from '@/app/lib/utils/async-timeout'

const CHUNK = 100
/** Deadline for the whole library download: headers and body. */
const TERMINUS_FETCH_TIMEOUT_MS = 30_000
/** The library page is well under 1 MiB; anything far larger is not it. */
const TERMINUS_MAX_HTML_BYTES = 16 * 1024 * 1024

export interface ExternalIngestOptions {
  apply: boolean
  publishClean: boolean
  visibility: 'public' | 'cluster'
  limit?: number | null
}

export interface ExternalIngestSummary {
  candidates: number
  /** Candidates per host; `unidentified` rows have no trustworthy link. */
  byHost: Record<string, number>
  alreadyQueued: number
  newCandidates: number
  publishable: number
  stageOnly: number
  /** Why candidates cannot publish. One candidate can count under several. */
  blocked: Record<string, number>
  repairable: number
  promotable: number
  staged: number
  published: number
  promoted: number
  repaired: number
  applied: boolean
}

const chunked = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size))
  return out
}

const candidateSortKey = (candidate: ExternalReplayCandidate): string =>
  `tm:${candidate.externalVideoId ?? candidate.videoUrl}`

async function readTextWithin(
  response: Response,
  maxBytes: number,
  url: string
): Promise<string> {
  const tooLarge = () => new Error(`GET ${url} body exceeds ${maxBytes} bytes`)
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (declared > maxBytes) {
    cancelResponseBody(response)
    throw tooLarge()
  }
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw tooLarge()
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export async function fetchTerminusCandidates(options?: {
  url?: string
  html?: string
  timeoutMs?: number
  maxBytes?: number
}): Promise<ExternalReplayCandidate[]> {
  const ctx = buildExternalNormalizationContext({
    playbooks: playbooks as {
      bosses: Array<{ id: string; boards?: string[] }>
    },
    // The live lineups, not the public snapshot in this repository.
    seasonLineups: SEASON_LINEUPS,
    globalConfig: GLOBAL_CONFIG
  })

  let html = options?.html
  if (html === undefined) {
    const url = options?.url ?? TERMINUS_REPLAY_LIBRARY_URL
    // The signal also aborts the body read, so one deadline covers both.
    const response = await fetch(url, {
      headers: { 'User-Agent': EXTERNAL_SNAPSHOT_USER_AGENT },
      signal: AbortSignal.timeout(
        options?.timeoutMs ?? TERMINUS_FETCH_TIMEOUT_MS
      )
    })
    if (!response.ok) {
      cancelResponseBody(response)
      throw new Error(`GET ${url} failed with HTTP ${response.status}`)
    }
    html = await readTextWithin(
      response,
      options?.maxBytes ?? TERMINUS_MAX_HTML_BYTES,
      url
    )
  }

  const library = extractTerminusReplayLibrary(html)
  return mergeDuplicateCandidates(
    library.replays.map((record) => normalizeTerminusReplay(record, ctx))
  ).sort((a, b) => candidateSortKey(a).localeCompare(candidateSortKey(b)))
}

interface QueuedRow {
  id: string
  review_status: string
  published_replay_id: string | null
  /**
   * Resolution captured at staging time. Season-lineup data covers only a
   * sliding ~10-season window, so promotion falls back to this stored value.
   */
  boss_id: string | null
  board_id: string | null
}

interface ExistingState {
  queueByKey: Map<string, QueuedRow>
  publishedIdByKey: Map<string, string>
}

type QueueLookupRow = QueuedRow & {
  external_key: string | null
  external_video_id: string | null
}

async function loadExistingState(db: SupabaseClient): Promise<ExistingState> {
  // Deliberately source-agnostic: a queue row for the same recording under ANY
  // source_system blocks re-staging. Rows written before external_key existed
  // are keyed by their YouTube id.
  const queueRows = await completeRows<QueueLookupRow>(
    (from, to) =>
      db
        .from('replay_ingest_queue')
        .select(
          'id, external_key, external_video_id, review_status, published_replay_id, boss_id, board_id',
          { count: 'exact' }
        )
        .or('external_key.not.is.null,external_video_id.not.is.null')
        .order('id', { ascending: true })
        .range(from, to),
    (row) => row.id
  )
  const queueByKey = new Map<string, QueuedRow>()
  for (const row of queueRows) {
    queueByKey.set(row.external_key ?? `youtube:${row.external_video_id}`, row)
  }

  // Catches replays published outside the queue. Keyed from the link, since the
  // same video appears as watch?v=/youtu.be/shorts shapes.
  const publishedRows = await completeRows<{
    id: string
    video_url: string | null
  }>(
    (from, to) =>
      db
        .from('boss_playbook_replays')
        .select('id, video_url', { count: 'exact' })
        .in('video_type', ['youtube', 'external'])
        .order('id', { ascending: true })
        .range(from, to),
    (row) => row.id
  )
  const publishedIdByKey = new Map<string, string>()
  for (const row of publishedRows) {
    const key = identifyExternalReplay(row.video_url)?.key
    if (key && !publishedIdByKey.has(key)) publishedIdByKey.set(key, row.id)
  }

  return { queueByKey, publishedIdByKey }
}

async function loadMetaTeamIds(
  db: SupabaseClient
): Promise<Map<string, string>> {
  const { data, error } = await db
    .from('meta_teams')
    .select('id, team_name')
    .eq('is_meta', true)
  if (error) throw new Error(`meta_teams lookup failed: ${error.message}`)
  return new Map(
    (data ?? []).map((row) => [row.team_name as string, row.id as string])
  )
}

function buildQueueRow(
  candidate: ExternalReplayCandidate,
  metaTeamIds: Map<string, string>
) {
  const metaTeamId = candidate.metaTeamName
    ? (metaTeamIds.get(candidate.metaTeamName) ?? null)
    : null
  return {
    source_system: candidate.sourceSystem,
    external_key: candidate.externalKey,
    external_video_id: candidate.externalVideoId,
    source_date_basis: candidate.dateBasis,
    source_libraries: candidate.sourceLibraries,
    raw_video_url: candidate.videoUrl,
    media_status: 'external',
    review_status: 'needs_review',
    boss: candidate.bossId ?? null,
    boss_id: candidate.bossId,
    board_id: candidate.boardId,
    map_id: candidate.mapNumber,
    encounter_role: candidate.encounterRole,
    season: candidate.season,
    tier: candidate.tier,
    damage: candidate.damage,
    units: candidate.units,
    meta_team_ids: metaTeamId ? [metaTeamId] : null,
    suggested_title: candidate.title,
    source_author: candidate.creator,
    posted_at: candidate.publishedAt,
    parse_flags: { missing: candidate.parseFlags.missing }
  }
}

/**
 * Re-attach the boss/board a staged row resolved to when it was staged.
 * Season lineups cover only a sliding ~10-season window, so re-normalizing an
 * older replay can lose its boss and strand it in `needs_review`. Recovers only
 * fields the fresh candidate lost; a fresh resolution always wins.
 */
function recoverStoredResolution(
  candidate: ExternalReplayCandidate,
  queueRow: QueuedRow
): ExternalReplayCandidate {
  if (candidate.bossId || !queueRow.boss_id) return candidate
  return {
    ...candidate,
    bossId: queueRow.boss_id,
    boardId: candidate.boardId ?? queueRow.board_id
  }
}

function buildPublishedRow(
  candidate: ExternalReplayCandidate,
  metaTeamIds: Map<string, string>,
  visibility: ExternalIngestOptions['visibility']
) {
  const metaTeamId = candidate.metaTeamName
    ? (metaTeamIds.get(candidate.metaTeamName) ?? null)
    : null
  return {
    boss_id: candidate.bossId!,
    title: candidate.title,
    video_type: externalVideoType(
      parseExternalReplayKey(candidate.externalKey)!.provider
    ),
    video_url: candidate.videoUrl,
    season: candidate.season,
    map_id: candidate.boardId,
    encounter_role: candidate.encounterRole,
    // Tier code goes to both columns so they cannot drift.
    difficulty: candidate.tier,
    rarity_set: candidate.tier,
    damage: candidate.damage,
    units: candidate.units,
    featured_for_season: false,
    meta_team_ids: metaTeamId ? [metaTeamId] : null,
    meta_team_id: metaTeamId,
    visibility,
    cluster_code: 'EOT',
    guild_code: null,
    contributor_id: null,
    source_system: candidate.sourceSystem,
    source_creator: candidate.creator,
    source_published_at: candidate.publishedAt,
    source_date_basis: candidate.dateBasis,
    source_libraries: candidate.sourceLibraries,
    external_key: candidate.externalKey,
    tags: buildExternalPublishTags(
      candidate.sourceSystem,
      candidate.encounterRole
    )
  }
}

const tally = (values: string[]): Record<string, number> => {
  const counts: Record<string, number> = {}
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1
  return counts
}

/**
 * Stage new candidates into replay_ingest_queue and, with publishClean,
 * publish every row without a publication blocker into boss_playbook_replays.
 * Idempotent; diffs against whichever database `db` points at.
 */
export async function ingestExternalReplays(
  db: SupabaseClient,
  allCandidates: ExternalReplayCandidate[],
  options: ExternalIngestOptions
): Promise<ExternalIngestSummary> {
  const candidates = options.limit
    ? allCandidates.slice(0, options.limit)
    : allCandidates

  const identified = candidates.filter((candidate) => candidate.externalKey)
  const [existing, metaTeamIds] = await Promise.all([
    loadExistingState(db),
    loadMetaTeamIds(db)
  ])
  const queueRowOf = (candidate: ExternalReplayCandidate) =>
    existing.queueByKey.get(candidate.externalKey!)
  const publishedIdOf = (candidate: ExternalReplayCandidate) =>
    existing.publishedIdByKey.get(candidate.externalKey!)
  const isPublishable = (candidate: ExternalReplayCandidate) =>
    options.publishClean && publicationBlockers(candidate).length === 0

  const newCandidates = identified.filter(
    (candidate) => !queueRowOf(candidate) && !publishedIdOf(candidate)
  )
  const publishable = newCandidates.filter(isPublishable)
  const stageOnly = newCandidates.filter((c) => !isPublishable(c))

  // Repair: a prior run that died between the publish insert and the queue mark
  // leaves a needs_review row whose replay is already published. Link it instead
  // of letting a reviewer publish it twice. Promote: a staged row that now
  // passes the gate, so a vocabulary fix needs no backfill.
  const repairable: Array<{ queueId: string; publishedId: string }> = []
  const promotable: Array<{
    queueId: string
    candidate: ExternalReplayCandidate
  }> = []
  for (const candidate of identified) {
    const queueRow = queueRowOf(candidate)
    if (queueRow?.review_status !== 'needs_review') continue
    if (queueRow.published_replay_id) continue
    const publishedId = publishedIdOf(candidate)
    if (publishedId) {
      repairable.push({ queueId: queueRow.id, publishedId })
      continue
    }
    const recovered = recoverStoredResolution(candidate, queueRow)
    if (isPublishable(recovered)) {
      promotable.push({ queueId: queueRow.id, candidate: recovered })
    }
  }

  const summary: ExternalIngestSummary = {
    candidates: candidates.length,
    byHost: tally(
      candidates.map(
        (candidate) =>
          parseExternalReplayKey(candidate.externalKey)?.provider ??
          'unidentified'
      )
    ),
    alreadyQueued: identified.filter(queueRowOf).length,
    newCandidates: newCandidates.length,
    publishable: publishable.length,
    stageOnly: stageOnly.length,
    blocked: tally(candidates.flatMap(publicationBlockers)),
    repairable: repairable.length,
    promotable: promotable.length,
    staged: 0,
    published: 0,
    promoted: 0,
    repaired: 0,
    applied: options.apply
  }

  if (!options.apply) return summary

  const approveQueueRow = async (
    row: Record<string, string>,
    publishedId: string
  ) => {
    const { error } = await db
      .from('replay_ingest_queue')
      .update({
        review_status: 'approved',
        published_replay_id: publishedId,
        reviewed_at: new Date().toISOString()
      })
      .match(row)
      // A reviewer may have decided since the lookup; their decision stands.
      .eq('review_status', 'needs_review')
    if (error) {
      throw new Error(
        `queue approve failed for ${JSON.stringify(row)}: ${error.message}`
      )
    }
  }
  const stage = async (chunk: ExternalReplayCandidate[]) => {
    const { error } = await db.from('replay_ingest_queue').upsert(
      chunk.map((candidate) => buildQueueRow(candidate, metaTeamIds)),
      { onConflict: 'source_system,external_key', ignoreDuplicates: true }
    )
    if (error) throw new Error(`queue upsert failed: ${error.message}`)
  }
  const publish = async (chunk: ExternalReplayCandidate[]) => {
    const { data, error } = await db
      .from('boss_playbook_replays')
      .insert(
        chunk.map((candidate) =>
          buildPublishedRow(candidate, metaTeamIds, options.visibility)
        )
      )
      .select('id, external_key')
    if (error) throw new Error(`publish failed: ${error.message}`)
    const idByKey = new Map(
      (data ?? []).map((row) => [row.external_key as string, row.id as string])
    )
    if (idByKey.size !== chunk.length) {
      throw new Error(
        `publish returned ${idByKey.size} of ${chunk.length} replays`
      )
    }
    return idByKey
  }

  for (const { queueId, publishedId } of repairable) {
    await approveQueueRow({ id: queueId }, publishedId)
    summary.repaired += 1
  }

  for (const chunk of chunked(stageOnly, CHUNK)) {
    await stage(chunk)
    summary.staged += chunk.length
  }

  for (const chunk of chunked(publishable, CHUNK)) {
    // Provenance first: if the process dies after the publish insert, the queue
    // rows already exist as needs_review and the next run repairs them.
    await stage(chunk)
    const idByKey = await publish(chunk)
    for (const [external_key, publishedId] of idByKey) {
      await approveQueueRow(
        { source_system: chunk[0]!.sourceSystem, external_key },
        publishedId
      )
      summary.published += 1
    }
  }

  for (const { queueId, candidate } of promotable) {
    const idByKey = await publish([candidate])
    await approveQueueRow({ id: queueId }, idByKey.get(candidate.externalKey!)!)
    summary.promoted += 1
  }

  return summary
}
