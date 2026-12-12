import type { Database } from '@tacticus/app-core/types'

export const colors = [
  { key: 'primary_color', label: 'Primary color', sample: '#245986' },
  { key: 'secondary_color', label: 'Secondary color', sample: '#273653' },
  { key: 'accent_color', label: 'Accent color', sample: '#e89d4d' }
] as const
export const fields = [
  'display_name',
  'short_name',
  'tagline',
  'description',
  'website_url',
  'discord_invite_url',
  'time_zone',
  'primary_color',
  'secondary_color',
  'accent_color'
] as const
export type IdentityKey = (typeof fields)[number]
export type IdentityDraft = Record<IdentityKey, string>
export type ClusterIdentity = Pick<
  Database['public']['Tables']['clusters']['Row'],
  'id' | 'cluster_code' | IdentityKey
>
export const isHex = (value: string) => /^#[\da-f]{6}$/i.test(value)

export function clusterIdentityDraft(data: ClusterIdentity): IdentityDraft {
  return {
    display_name: data.display_name ?? '',
    short_name: data.short_name ?? '',
    tagline: data.tagline ?? '',
    description: data.description ?? '',
    website_url: data.website_url ?? '',
    discord_invite_url: data.discord_invite_url ?? '',
    time_zone: data.time_zone ?? '',
    primary_color: data.primary_color ?? '',
    secondary_color: data.secondary_color ?? '',
    accent_color: data.accent_color ?? ''
  }
}

export function publicLink(value: string) {
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (!url.hostname || url.username || url.password) return null
    return url.href
  } catch {
    return null
  }
}

export function identityChanges(original: IdentityDraft, draft: IdentityDraft) {
  const changes: Partial<IdentityDraft> = {}
  for (const key of fields) {
    if (original[key].trim() !== draft[key].trim())
      changes[key] = draft[key].trim()
  }
  return changes
}

export function identityErrors(original: IdentityDraft, draft: IdentityDraft) {
  const changed = identityChanges(original, draft)
  const errors: Partial<IdentityDraft> = {}
  if (changed.display_name === '') errors.display_name = 'Enter a display name.'
  for (const key of ['website_url', 'discord_invite_url'] as const) {
    if (changed[key] && !publicLink(changed[key]))
      errors[key] = 'Enter a full web address or leave this field blank.'
  }
  if (changed.time_zone) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: changed.time_zone })
    } catch {
      errors.time_zone = 'Enter a time zone such as Europe/Paris or UTC.'
    }
  }
  for (const { key } of colors)
    if (changed[key] !== undefined && !isHex(draft[key].trim()))
      errors[key] = 'Use # and six hex digits.'
  return errors
}
