import type { PlayerMapping } from '@tacticus/app-core/types'
import type { ExtendedMember } from './types'
import type { TokenUsageData, TokenUsageSummary, BombStatus } from './types'
import { TOKEN_CAP } from './types'

export function getApiKeyStatus(
  member: Pick<ExtendedMember, 'hasApiKey' | 'api_key_is_valid'>
): 'valid' | 'invalid' | 'missing' {
  if (!member.hasApiKey) return 'missing'
  if (member.api_key_is_valid === false) return 'invalid'
  return 'valid'
}

function balanceFor(
  member: PlayerMapping,
  data: Record<string, TokenUsageData>
) {
  const name = member.display_name?.trim()
  const candidates = [
    member.player_id && data['player:' + member.player_id],
    member.user_id && data['user:' + member.user_id],
    member.player_id && data[member.player_id],
    member.user_id && data[member.user_id],
    name && data[name],
    name && data['norm:' + name.toLowerCase()]
  ]
  for (const row of candidates) {
    if (!row) continue
    if (row.player_id && member.player_id && row.player_id !== member.player_id)
      continue
    if (row.user_id && member.user_id && row.user_id !== member.user_id)
      continue
    return row
  }
  return null
}

export function getTokenUsageSummary(
  member: PlayerMapping,
  tokenData: Record<string, TokenUsageData>
): TokenUsageSummary | null {
  const data = balanceFor(member, tokenData)
  if (
    !data ||
    data.tokens_available == null ||
    !Number.isFinite(data.tokens_available)
  )
    return null
  return {
    used: data.tokens_used,
    max: TOKEN_CAP,
    available: Math.max(0, Math.min(TOKEN_CAP, data.tokens_available)),
    nextSeconds: Number.isFinite(data.token_next_in_seconds)
      ? (data.token_next_in_seconds ?? null)
      : null
  }
}

export function getBombStatus(
  member: PlayerMapping,
  tokenData: Record<string, TokenUsageData>
): BombStatus | null {
  const data = balanceFor(member, tokenData)
  if (
    !data ||
    data.bombs_available_live == null ||
    !Number.isFinite(data.bombs_available_live)
  )
    return null
  return {
    available: data.bombs_available_live > 0,
    used: data.bombs_used ?? 0,
    nextSeconds: Number.isFinite(data.bomb_next_in_seconds)
      ? (data.bomb_next_in_seconds ?? null)
      : null
  }
}

/** `||`, not `??`, is load-bearing: `searchParams.get` returns '' when present-but-empty. */
export function resolveSelectedSeason(
  urlSeason: string | null | undefined,
  initialSeason: string = ''
): string {
  return urlSeason || initialSeason
}

export function getPreferenceIcon(preference: string): string {
  switch (preference) {
    case 'preferred':
      return 'Prefer'
    case 'avoid':
      return 'Avoid'
    default:
      return 'Neutral'
  }
}

export function formatPerformancePercent(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const rounded = Math.round(value * 10) / 10
  return (rounded > 0 ? '+' : '') + rounded + '%'
}

export function formatRelativeTime(
  dateString: string | null | undefined
): string {
  if (!dateString) return 'Never'

  const date = new Date(dateString)
  if (isNaN(date.getTime())) return 'Never'

  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`
  return `${Math.floor(diffDays / 30)}mo ago`
}
