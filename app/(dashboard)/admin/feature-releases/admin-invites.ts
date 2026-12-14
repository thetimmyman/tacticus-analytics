import { isRecord } from '@/app/lib/utils/coerce'

export interface GuildMember {
  player_id: string
  display_name: string
  role: string | null
  has_account: boolean
  active_invite_code: { code: string; expires_at: string } | null
}

export interface InviteCode {
  id: string
  code: string | null
  player_id: string
  display_name: string
  guild_code: string
  created_at: string
  expires_at: string
  used_at: string | null
  revoked_at: string | null
}

export interface LiveInvite {
  code: string
  name: string
  detail?: string | null
  expires_at: string
}
export type Invitation =
  | { kind: 'create'; target: GuildMember }
  | { kind: 'revoke'; target: InviteCode }
  | { kind: 'view'; invite: LiveInvite; created?: boolean }

const timestamp = (value: unknown) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
const hasCode = (value: unknown) =>
  typeof value === 'string' && value.trim().length > 0

export function readMembers(value: unknown): GuildMember[] {
  if (
    !isRecord(value) ||
    !Array.isArray(value.members) ||
    !value.members.every(
      (m) =>
        isRecord(m) &&
        typeof m.player_id === 'string' &&
        typeof m.display_name === 'string' &&
        typeof m.has_account === 'boolean' &&
        (m.role === null || typeof m.role === 'string') &&
        (m.active_invite_code === null ||
          (isRecord(m.active_invite_code) &&
            hasCode(m.active_invite_code.code) &&
            timestamp(m.active_invite_code.expires_at)))
    )
  )
    throw new Error('Invalid guild roster')
  return value.members
}
export function readCodes(value: unknown, guild: string): InviteCode[] {
  if (
    !isRecord(value) ||
    !Array.isArray(value.codes) ||
    !value.codes.every(
      (item) =>
        isRecord(item) &&
        item.guild_code === guild &&
        typeof item.id === 'string' &&
        typeof item.player_id === 'string' &&
        typeof item.display_name === 'string' &&
        timestamp(item.created_at) &&
        timestamp(item.expires_at) &&
        (item.used_at === null || timestamp(item.used_at)) &&
        (item.revoked_at === null || timestamp(item.revoked_at)) &&
        (item.code === null || hasCode(item.code))
    )
  )
    throw new Error('Invalid invite history')
  return value.codes
}
export function createdInvite(value: unknown, target: GuildMember): LiveInvite {
  if (
    !isRecord(value) ||
    value.success !== true ||
    (value.player_name !== undefined &&
      value.player_name !== target.display_name) ||
    typeof value.code !== 'string' ||
    !value.code.trim() ||
    typeof value.expires_at !== 'string' ||
    !(Date.parse(value.expires_at) > Date.now())
  )
    throw new Error('Invalid invite response')
  return {
    name: target.display_name,
    detail: target.role,
    code: value.code,
    expires_at: value.expires_at
  }
}
export function codeState(item: InviteCode, now: number) {
  if (item.used_at) return 'Used'
  if (item.revoked_at) return 'Revoked'
  if (Date.parse(item.expires_at) <= now) return 'Expired'
  return item.code ? 'Active' : 'Unavailable'
}
export function memberState(member: GuildMember, now: number) {
  if (member.has_account) return 'Claimed'
  if (
    member.active_invite_code &&
    Date.parse(member.active_invite_code.expires_at) > now
  )
    return 'Invited'
  return 'Ready'
}

export function inviteDate(iso: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  }).format(new Date(iso))
}
