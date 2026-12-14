import type { BanSubjectType } from '@/app/lib/auth/user-bans'
import { isRecord } from '@/app/lib/utils/coerce'

export interface BanRow {
  id: string
  ban_group_id: string
  auth_user_id: string
  subject_type: BanSubjectType
  subject_value: string
  reason: string | null
  banned_by: string | null
  banned_at: string
  expires_at: string | null
  lifted_at: string | null
  lifted_by: string | null
  lift_reason: string | null
}

export interface BanGroup {
  id: string
  rows: BanRow[]
  reason: string | null
  bannedAt: string
  expiresAt: string | null
  liftedAt: string | null
  liftReason: string | null
  status: 'active' | 'expired' | 'lifted'
}

export const SUBJECT_LABELS: Record<BanSubjectType, string> = {
  user_id: 'App account',
  email: 'Email address',
  discord_user_id: 'Discord identity',
  player_id: 'Tacticus player'
}

export function formatLocalDateTimeInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return [
    date.getFullYear(),
    '-',
    pad(date.getMonth() + 1),
    '-',
    pad(date.getDate()),
    'T',
    pad(date.getHours()),
    ':',
    pad(date.getMinutes())
  ].join('')
}

export function isSubject(value: unknown): value is BanSubjectType {
  return typeof value === 'string' && Object.hasOwn(SUBJECT_LABELS, value)
}
function validDate(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}
function isBanRow(value: unknown): value is BanRow {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.ban_group_id === 'string' &&
    typeof value.auth_user_id === 'string' &&
    isSubject(value.subject_type) &&
    typeof value.subject_value === 'string' &&
    validDate(value.banned_at) &&
    (value.lifted_at === null || validDate(value.lifted_at)) &&
    (value.expires_at === null || validDate(value.expires_at))
  )
}
export interface BanPage {
  active: BanRow[]
  history: BanRow[]
  next: string | null
}
export function parseBanPage(value: unknown): BanPage {
  if (
    !isRecord(value) ||
    !Array.isArray(value.activeBans) ||
    !Array.isArray(value.historyBans) ||
    !value.activeBans.every(isBanRow) ||
    !value.historyBans.every(isBanRow) ||
    typeof value.historyHasMore !== 'boolean' ||
    (value.historyHasMore &&
      (!value.nextHistoryCursor || typeof value.nextHistoryCursor !== 'string'))
  )
    throw new Error('Incomplete ban records')
  return {
    active: value.activeBans,
    history: value.historyBans,
    next: value.historyHasMore ? String(value.nextHistoryCursor) : null
  }
}

// History is paged by identifier. Groups can cross page boundaries. The
// refreshed newest page wins over older copies when a ban has just been lifted.
export function mergeBanPages(
  current: BanPage,
  older: BanPage,
  recent: BanPage
): BanPage {
  if (older.next && older.next === current.next)
    throw new Error('History did not advance')
  const history = new Map<string, BanRow>()
  for (const row of [...current.history, ...older.history, ...recent.history])
    history.set(row.id, row)
  for (const row of recent.active) history.delete(row.id)
  return {
    active: recent.active,
    history: [...history.values()],
    next: older.next
  }
}

export function groupBans(page: BanPage, now: number): BanGroup[] {
  const groups = new Map<string, BanRow[]>()
  for (const row of [...page.active, ...page.history]) {
    const group = groups.get(row.ban_group_id) ?? []
    group.push(row)
    groups.set(row.ban_group_id, group)
  }
  const result: BanGroup[] = []
  for (const [id, rows] of groups) {
    const first = rows[0]!
    const ended = rows.find((row) => row.lifted_at !== null)
    const expired =
      first.expires_at !== null && Date.parse(first.expires_at) <= now
    result.push({
      id,
      rows,
      reason: first.reason,
      bannedAt: first.banned_at,
      expiresAt: first.expires_at,
      liftedAt: ended?.lifted_at ?? null,
      liftReason: ended?.lift_reason ?? null,
      status: ended ? 'lifted' : expired ? 'expired' : 'active'
    })
  }
  return result.sort(
    (a, b) =>
      Number(b.status === 'active') - Number(a.status === 'active') ||
      Date.parse(b.bannedAt) - Date.parse(a.bannedAt) ||
      a.id.localeCompare(b.id)
  )
}
export function stillActive(target: BanGroup, page: BanPage) {
  const actual = page.active.filter((row) => row.ban_group_id === target.id)
  return (
    actual.length === target.rows.length &&
    (!target.expiresAt || Date.parse(target.expiresAt) > Date.now()) &&
    target.rows.every((expected) =>
      actual.some(
        (row) =>
          row.id === expected.id &&
          row.auth_user_id === expected.auth_user_id &&
          row.subject_type === expected.subject_type &&
          row.subject_value === expected.subject_value &&
          row.expires_at === expected.expires_at &&
          !row.lifted_at
      )
    )
  )
}

export function formatBanDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  }).format(new Date(value))
}
export function identifiers(n: number) {
  return n + ' ' + (n === 1 ? 'identifier' : 'identifiers')
}
