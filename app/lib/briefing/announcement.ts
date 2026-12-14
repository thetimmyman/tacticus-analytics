export const BRIEFING_ANNOUNCEMENT_LIMIT = 10
export const ANNOUNCEMENT_TYPES = [
  'news',
  'promo',
  'announcement',
  'event'
] as const
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number]

export interface NewsItem {
  id: string
  type: AnnouncementType | 'feature' | 'seasonal'
  title: string
  description: string
  href?: string
  external?: boolean
  expiresAt?: Date
  publishedAt?: number
  promoCode?: string
}

interface AnnouncementRecord {
  id: string
  title: string
  description: string | null
  item_type: string
  promo_code: string | null
  link_url: string | null
  created_at: string | null
  starts_at: string | null
  expires_at: string | null
}

export function announcementLink(raw: string | null | undefined) {
  const href = raw?.trim()
  if (!href || href.includes('\\') || /\s/.test(href)) return null
  if (href.startsWith('/') && !href.startsWith('//'))
    return { href, external: false }
  if (!/^https?:\/\//i.test(href)) return null
  try {
    const url = new URL(href)
    if (!url.hostname || url.username || url.password) return null
    return { href, external: true }
  } catch {
    return null
  }
}

// The editor preview and the briefing must agree on the destination,
// active content and first possible publication time.
export function toAnnouncement(item: AnnouncementRecord): NewsItem {
  const type =
    ANNOUNCEMENT_TYPES.find((value) => value === item.item_type) ??
    'announcement'
  const publishedAt = Math.max(
    ...[item.created_at, item.starts_at].map((date) =>
      date ? Date.parse(date) : 0
    )
  )
  return {
    id: item.id,
    title: item.title,
    type,
    description: item.description ?? '',
    ...announcementLink(item.link_url),
    expiresAt: item.expires_at ? new Date(item.expires_at) : undefined,
    publishedAt: publishedAt || undefined,
    promoCode:
      type === 'promo' ? item.promo_code?.trim() || undefined : undefined
  }
}
