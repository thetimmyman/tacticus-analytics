import {
  announcementLink,
  ANNOUNCEMENT_TYPES,
  BRIEFING_ANNOUNCEMENT_LIMIT,
  type AnnouncementType
} from '@/app/lib/briefing/announcement'
import { isRecord } from '@/app/lib/utils/coerce'

export interface CarouselItem {
  id: string
  title: string
  description: string | null
  link_url: string | null
  item_type: AnnouncementType
  promo_code: string | null
  is_active: boolean
  priority: number
  starts_at: string | null
  expires_at: string | null
  created_at: string | null
  updated_at: string | null
}

const dateOrNull = (value: unknown) =>
  value === null ||
  (typeof value === 'string' && Number.isFinite(Date.parse(value)))
const textOrNull = (value: unknown) =>
  value === null || typeof value === 'string'
function isItem(value: unknown): value is CarouselItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.title === 'string' &&
    textOrNull(value.description) &&
    textOrNull(value.link_url) &&
    textOrNull(value.promo_code) &&
    ANNOUNCEMENT_TYPES.some((key) => key === value.item_type) &&
    typeof value.is_active === 'boolean' &&
    Number.isInteger(value.priority) &&
    dateOrNull(value.created_at) &&
    dateOrNull(value.updated_at) &&
    dateOrNull(value.starts_at) &&
    dateOrNull(value.expires_at)
  )
}
export function readItem(value: unknown): CarouselItem {
  if (!isRecord(value)) throw new Error('Missing update')
  const result = {
    ...value,
    is_active: value.is_active === null ? false : value.is_active,
    priority: value.priority === null ? 0 : value.priority
  }
  if (!isItem(result)) throw new Error('Invalid update')
  return result
}
export function readCarousel(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.items))
    throw new Error('Invalid update list')
  return value.items.map(readItem)
}

export type PublicationStatus =
  'On home' | 'Waiting' | 'Scheduled' | 'Hidden' | 'Expired'
export interface Publication {
  item: CarouselItem
  status: PublicationStatus
  position: number | null
}

export function publicationList(
  items: CarouselItem[],
  now: number
): Publication[] {
  let rank = 0
  return [...items]
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? '') ||
        a.id.localeCompare(b.id)
    )
    .map((item) => {
      if (item.expires_at && Date.parse(item.expires_at) <= now)
        return { item, status: 'Expired', position: null }
      if (!item.is_active) return { item, status: 'Hidden', position: null }
      if (item.starts_at && Date.parse(item.starts_at) > now)
        return { item, status: 'Scheduled', position: null }
      rank++
      return {
        item,
        status: rank <= BRIEFING_ANNOUNCEMENT_LIMIT ? 'On home' : 'Waiting',
        position: rank
      }
    })
}

export function localDateInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function timestamp(value: string, original: string | null) {
  if (!value) return null
  // Editing a title must preserve the exact saved instant, including
  // seconds and the original occurrence of a repeated hour.
  if (original && value === localDateInput(original)) return original
  const instant = new Date(value)
  if (!Number.isFinite(instant.getTime())) return undefined
  const iso = instant.toISOString()
  return localDateInput(iso) === value ? iso : undefined
}

export function toDraft(item?: CarouselItem | null) {
  return {
    title: item?.title ?? '',
    description: item?.description ?? '',
    item_type: item?.item_type ?? 'news',
    promo_code: item?.promo_code ?? '',
    link_url: item?.link_url ?? '',
    is_active: item?.is_active ?? true,
    priority: String(item?.priority ?? 0),
    starts_at: localDateInput(item?.starts_at ?? null),
    expires_at: localDateInput(item?.expires_at ?? null)
  }
}
export type Draft = ReturnType<typeof toDraft>
export type UpdateData = Omit<CarouselItem, 'id' | 'created_at' | 'updated_at'>
export type DraftCheck =
  | { data: UpdateData; error?: never; field?: never }
  | { error: string; field: keyof Draft; data?: never }

export function prepareUpdate(
  draft: Draft,
  original: CarouselItem | null,
  now: number
): DraftCheck {
  const title = draft.title.trim()
  if (!title) return { error: 'Enter a headline.', field: 'title' }
  const promo = draft.item_type === 'promo' ? draft.promo_code.trim() : null
  if (promo === '')
    return {
      error: 'Enter the promo code players should copy.',
      field: 'promo_code'
    }
  const link = draft.link_url.trim()
  if (link && !announcementLink(link))
    return {
      error: 'Enter a full web address or a destination beginning with /.',
      field: 'link_url'
    }
  const priority = Number(draft.priority)
  if (
    !draft.priority.trim() ||
    !Number.isInteger(priority) ||
    Math.abs(priority) > 2147483647
  )
    return { error: 'Choose a whole number for priority.', field: 'priority' }
  const start = timestamp(draft.starts_at, original?.starts_at ?? null)
  const end = timestamp(draft.expires_at, original?.expires_at ?? null)
  if (start === undefined)
    return { error: 'Choose a valid local start time.', field: 'starts_at' }
  if (end === undefined)
    return { error: 'Choose a valid local end time.', field: 'expires_at' }
  if (start && end && Date.parse(start) >= Date.parse(end))
    return { error: 'The end must be after the start.', field: 'expires_at' }
  if (draft.is_active && end && Date.parse(end) <= now)
    return {
      error: 'Choose a future end time or hide this update.',
      field: 'expires_at'
    }
  return {
    data: {
      title,
      description: draft.description.trim() || null,
      link_url: link || null,
      item_type: draft.item_type,
      promo_code: promo,
      priority,
      starts_at: start,
      expires_at: end,
      is_active: draft.is_active
    }
  }
}

export function publicationTime(iso: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  }).format(new Date(iso))
}

export function getCarouselTimeRemaining(
  expiresAt: string | null,
  now = new Date()
) {
  if (!expiresAt) return null
  const diff = new Date(expiresAt).getTime() - now.getTime()
  if (diff <= 0) return 'Expired'

  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))

  if (days > 0) return `${days}d ${hours}h remaining`
  if (hours > 0) return `${hours}h ${minutes}m remaining`
  return minutes ? `${minutes}m remaining` : 'Less than 1m remaining'
}
