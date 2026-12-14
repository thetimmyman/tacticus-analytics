import { isRecord } from '@/app/lib/utils/coerce'
import { readItem, type CarouselItem, type UpdateData } from './carousel-model'

export const homepageEndpoint = '/api/admin/carousel'
export type Change =
  | { kind: 'save'; item: CarouselItem | null; data: UpdateData }
  | { kind: 'visibility' | 'delete'; item: CarouselItem }
type Result =
  | { status: 'saved'; item: CarouselItem }
  | { status: 'deleted'; id: string }
  | { status: 'conflict' | 'uncertain' | 'rejected' }

export function sameContent(saved: CarouselItem, data: Partial<UpdateData>) {
  return (Object.keys(data) as (keyof UpdateData)[]).every((key) => {
    const received = saved[key]
    const expected = data[key]
    if (
      (key === 'starts_at' || key === 'expires_at') &&
      typeof received === 'string' &&
      typeof expected === 'string'
    )
      return Date.parse(received) === Date.parse(expected)
    return received === expected
  })
}

export async function saveHomepageUpdate(change: Change): Promise<Result> {
  const { item } = change
  const path =
    homepageEndpoint + (item ? '/' + encodeURIComponent(item.id) : '')
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 15000)
  const payload =
    change.kind === 'save'
      ? change.data
      : change.kind === 'visibility'
        ? { is_active: !change.item.is_active }
        : undefined
  try {
    const response = await fetch(path, {
      method: change.kind === 'delete' ? 'DELETE' : item ? 'PUT' : 'POST',
      headers: {
        ...(item
          ? { 'If-Match': JSON.stringify(item.updated_at ?? 'initial') }
          : {}),
        ...(payload ? { 'Content-Type': 'application/json' } : {})
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: controller.signal
    })
    if (response.status === 409) return { status: 'conflict' }
    if (!response.ok)
      return {
        status:
          response.status >= 500 || response.status === 408
            ? 'uncertain'
            : 'rejected'
      }
    const result: unknown = await response.json()
    if (!isRecord(result) || controller.signal.aborted)
      return { status: 'uncertain' }
    if (change.kind === 'delete')
      return result.success === true && result.id === change.item.id
        ? { status: 'deleted', id: change.item.id }
        : { status: 'uncertain' }
    const saved = readItem(result.item)
    if (
      !saved.updated_at ||
      (item &&
        (saved.id !== item.id || saved.updated_at === item.updated_at)) ||
      !payload ||
      !sameContent(saved, payload)
    )
      return { status: 'uncertain' }
    return { status: 'saved', item: saved }
  } catch {
    return { status: 'uncertain' }
  } finally {
    window.clearTimeout(timer)
  }
}
