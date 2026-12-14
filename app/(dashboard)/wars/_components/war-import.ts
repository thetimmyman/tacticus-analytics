import { extractErrorMessage } from '@/app/lib/utils/error-message'
import {
  WAR_IMPORT_LIMITS as limits,
  warImportPayloadSchema,
  type WarImportData
} from '@/app/lib/war/import-schema'

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

function payloadAspects(p: unknown): { war: boolean; status: boolean } {
  let war = false
  let status = false
  if (!isPlainObject(p)) return { war, status }

  const eventResults = p.eventResults
  if (Array.isArray(eventResults)) {
    for (const r of eventResults) {
      const erd = isPlainObject(r) ? r.eventResponseData : undefined
      if (!isPlainObject(erd)) continue
      if (Array.isArray(erd.activityLogs)) war = true
      const gws = erd.guildWarStatus
      if (isPlainObject(gws) && Array.isArray(gws.members)) status = true
    }
  }

  const player = p.player
  if (isPlainObject(player)) {
    const hero = player.hero
    const live = isPlainObject(hero) ? hero.liveEvents : undefined
    if (isPlainObject(live) && Array.isArray(live.liveEvents)) war = true
  }

  return { war, status }
}

function describeRawPayload(parsed: unknown): {
  warResponses: number
  statusResponses: number
} {
  const payloads = Array.isArray(parsed) ? parsed : [parsed]
  let warResponses = 0
  let statusResponses = 0
  for (const p of payloads) {
    const { war, status } = payloadAspects(p)
    if (war) warResponses++
    if (status) statusResponses++
  }
  return { warResponses, statusResponses }
}

export type Counts = {
  wars: number
  zones: number
  attempts: number
  participation: number
  battles?: number
  lineups?: number
}
type Archive = {
  kind: 'archive'
  data: { wars: WarImportData[] }
  counts: Counts
}
type Raw = {
  kind: 'raw'
  data: unknown
  warResponses: number
  statusResponses: number
}
type Problem = { kind: 'error'; error: string }
export type ImportReview = { kind: 'empty' } | Problem | Archive | Raw
export type Outcome = {
  success: boolean
  message: string
  counts?: Counts
  note?: string
}

const tooLarge =
  'The import must fit in 10 MB including the guild and options. Split the report into smaller files.'
const invalid = (error: string): Problem => ({ kind: 'error', error })
const bytes = (text: string) => new TextEncoder().encode(text).length
const collections: Record<string, string> = {
  wars: 'War',
  zones: 'Zone',
  attempts: 'Attempt',
  participation: 'Participant',
  assigned_players: 'Assigned player',
  units_used: 'Unit'
}
function issueName(path: PropertyKey[]) {
  const trail: string[] = []
  for (const part of path) {
    if (typeof part === 'number' && trail.length)
      trail[trail.length - 1] += ' ' + (part + 1)
    else trail.push(collections[String(part)] ?? String(part))
  }
  return trail.join(' › ')
}
function archiveReview(value: unknown): Archive | Problem {
  if (isPlainObject(value) && Array.isArray(value.wars)) {
    if (!value.wars.length)
      return invalid(
        'This file contains no wars. Choose a report with at least one war.'
      )
    if (value.wars.length > limits.wars)
      return invalid('Choose up to ' + limits.wars + ' wars per import.')
  }
  const parsed = warImportPayloadSchema.safeParse(value)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    if (!issue) return invalid('Check the report against the example file.')
    const field = issue.path.at(-1)
    if (issue.code === 'too_big' && field === 'attempts')
      return invalid(
        issueName(issue.path.slice(0, -1)) +
          ' allows up to ' +
          limits.attemptsPerZone +
          ' attempts.'
      )
    const name = issueName(issue.path)
    if (field === 'war_status')
      return invalid(name + ' must be active, completed, cancelled or failed.')
    if (field === 'war_result')
      return invalid(name + ' must be win, loss or draw.')
    if (field === 'event_id')
      return invalid(
        name +
          ' needs a complete event ID. Compare it with the original export.'
      )
    if (issue.code === 'too_big')
      return invalid(name + ' exceeds the limit of ' + issue.maximum + '.')
    if (issue.code === 'too_small')
      return invalid(
        name + ' is missing or below the minimum of ' + issue.minimum + '.'
      )
    if (issue.code === 'invalid_type') {
      switch (issue.expected) {
        case 'object':
          return invalid(
            name + ' is missing or incomplete. Check this entry in the file.'
          )
        case 'array':
          return invalid(name + ' must be a list in square brackets.')
        case 'string':
          return invalid(name + ' needs a text value in quotes.')
        case 'number':
          return invalid(name + ' needs a number without quotes.')
        case 'boolean':
          return invalid(name + ' must be true or false.')
      }
    }
    return invalid('Check ' + name + ' against the example file.')
  }
  const counts: Counts = {
    wars: parsed.data.wars.length,
    zones: 0,
    attempts: 0,
    participation: 0
  }
  for (const war of parsed.data.wars) {
    counts.zones += war.zones.length
    counts.participation += war.participation.length
    for (const zone of war.zones) counts.attempts += zone.attempts.length
  }
  return { kind: 'archive', data: parsed.data, counts }
}

export function inspectWarInput(text: string): ImportReview {
  if (!text.trim()) return { kind: 'empty' }
  if (text.length > limits.maxBytes || bytes(text) > limits.maxBytes)
    return invalid(tooLarge)
  let data: unknown
  try {
    data = JSON.parse(text.trim())
  } catch {
    return invalid(
      'Invalid JSON. Check the brackets, quotes and commas, or download the example.'
    )
  }
  if (isPlainObject(data) && 'wars' in data) return archiveReview(data)
  const parts = describeRawPayload(data)
  if (!parts.statusResponses && !parts.warResponses)
    return invalid(
      'Unrecognized format. Choose a war export, an activity log or a guild war status response.'
    )
  return { kind: 'raw', data, ...parts }
}
export function prepareImport(
  guild: string,
  review: ImportReview,
  season: string,
  number: string
): { body: string | null; error?: string } {
  if (review.kind === 'empty' || review.kind === 'error' || !guild)
    return { body: null }
  const overrides: { war_season?: number; war_number?: number } = {}
  if (review.kind === 'raw' && review.warResponses) {
    if (season) {
      if (!/^\d+$/.test(season) || Number(season) < 1 || Number(season) > 500)
        return {
          body: null,
          error: 'Choose a season from 1 to 500 or leave it blank.'
        }
      overrides.war_season = Number(season)
    }
    if (number) {
      if (!/^[1-6]$/.test(number))
        return { body: null, error: 'Choose war 1 to 6 or use Auto.' }
      overrides.war_number = Number(number)
    }
  }
  try {
    const body = JSON.stringify({
      guild_code: guild,
      data: review.data,
      ...(Object.keys(overrides).length ? { overrides } : {})
    })
    return bytes(body) > limits.maxBytes
      ? { body: null, error: tooLarge }
      : { body }
  } catch {
    return {
      body: null,
      error: 'This report is too deeply nested. Check the file and try again.'
    }
  }
}

const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
function savedCounts(value: unknown): Counts | undefined {
  if (!isPlainObject(value)) return
  const { wars, zones, attempts, participation, battles, lineups } = value
  if (count(wars) && count(zones) && count(attempts) && count(participation))
    return {
      wars,
      zones,
      attempts,
      participation,
      ...(count(battles) ? { battles } : {}),
      ...(count(lineups) ? { lineups } : {})
    }
  return undefined
}

export function importOutcome(ok: boolean, rawText: string): Outcome {
  const unreadable = {
    success: false,
    message:
      'The server returned an unreadable response. Check war history before trying again.'
  }
  let data: unknown
  try {
    data = JSON.parse(rawText)
  } catch {
    return unreadable
  }
  if (!isPlainObject(data)) return unreadable
  const counts = savedCounts(data.counts)
  if (ok && data.success !== true && data.success !== false)
    return {
      success: false,
      message:
        'Could not confirm the import. Check war history before trying again.'
    }
  const success = ok && data.success === true
  const detail = Array.isArray(data.details)
    ? data.details
        .filter((item): item is string => typeof item === 'string')
        .slice(0, 3)
        .join(' ')
    : ''
  const message =
    detail ||
    extractErrorMessage(
      data,
      success
        ? 'War reports imported.'
        : 'Import failed. Check your file and try again.'
    )
  const note = Array.isArray(data.missing)
    ? data.missing
        .filter(
          (item): item is string =>
            typeof item === 'string' && !/<[^>]+>/.test(item)
        )
        .join(' ')
    : ''
  return {
    success,
    counts,
    note,
    message: /<[^>]+>/.test(message)
      ? success
        ? 'War reports imported.'
        : unreadable.message
      : message
  }
}

// Preserve the original export even if it is too large to import here.
export function reviewDownload(guild: string, data: unknown) {
  if (!isPlainObject(data) || !Array.isArray(data.wars)) return null
  const wars = data.wars.length
  if (!wars) return { wars, warning: null }
  const checked = archiveReview(data)
  const warning =
    checked.kind === 'error'
      ? checked.error
      : (prepareImport(guild, checked, '', '').error ?? null)
  return { wars, warning }
}
