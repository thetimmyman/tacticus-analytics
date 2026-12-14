import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CarouselManager } from '@/app/(dashboard)/admin/feature-releases/CarouselManager'
import {
  getCarouselTimeRemaining,
  localDateInput,
  prepareUpdate,
  toDraft,
  publicationList,
  type CarouselItem
} from '@/app/(dashboard)/admin/feature-releases/carousel-model'

const ITEM: CarouselItem = {
  id: 'item-1',
  title: 'Launch',
  description: 'A seasonal update',
  link_url: null,
  item_type: 'news',
  promo_code: null,
  is_active: true,
  priority: 2,
  starts_at: null,
  expires_at: null,
  created_at: '2026-08-01T00:00:00Z',
  updated_at: '2026-08-01T00:00:00.451832Z'
}
const second: CarouselItem = {
  ...ITEM,
  id: 'item-2',
  title: 'Second',
  priority: 1
}
const promo: CarouselItem = {
  ...ITEM,
  id: 'bonus',
  title: 'Season reward',
  item_type: 'promo',
  promo_code: 'TESTCODE'
}

function setup(
  mode:
    | 'ok'
    | 'denied'
    | 'failed'
    | 'malformed'
    | 'stale'
    | 'unknown'
    | 'slow' = 'ok',
  initial = [ITEM]
) {
  let rows = initial
  let reads = 0
  const writes = vi.fn()
  let finish!: (response: Response) => void
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!init?.method) {
        reads++
        if (reads === 1 && mode === 'failed')
          return Response.json({}, { status: 503 })
        if (reads === 1 && mode === 'malformed')
          return Response.json({ items: [{ title: 'Broken' }] })
        return Response.json({ items: rows })
      }
      const url = String(input)
      const data = init.body ? JSON.parse(String(init.body)) : null
      writes(url, init.method, new Headers(init.headers).get('if-match'), data)
      if (mode === 'denied')
        return Response.json(
          { error: 'Unexpected service detail' },
          { status: 400 }
        )
      if (mode === 'unknown') return Response.json({}, { status: 503 })
      if (mode === 'stale') {
        rows = [
          {
            ...ITEM,
            title: 'A newer revision',
            updated_at: '2026-08-01T00:44:00Z'
          }
        ]
        return Response.json({}, { status: 409 })
      }
      if (mode === 'slow')
        return new Promise<Response>((resolve) => {
          finish = resolve
        })
      const updated = rows.find((item) => url.endsWith('/' + item.id))
      if (init.method === 'DELETE' && updated) {
        rows = rows.filter((item) => item.id !== updated.id)
        return Response.json({ success: true, id: updated.id })
      }
      const item = {
        ...(updated ?? { ...ITEM, id: 'fresh' }),
        ...data,
        updated_at: '2026-08-02T12:00:00Z'
      }
      rows = [...rows.filter((row) => row.id !== item.id), item]
      return Response.json({ item })
    })
  )
  render(<CarouselManager />)
  return {
    writes,
    release: () =>
      finish(
        Response.json({
          item: {
            ...ITEM,
            id: 'fresh',
            title: 'Example',
            description: null,
            priority: 0
          }
        })
      )
  }
}
const find = (name: string) => screen.findByRole('button', { name })
const click = async (name: string) => fireEvent.click(await find(name))
const set = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
const accept = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name })
  )
afterEach(() => vi.unstubAllGlobals())

describe('Homepage publishing', () => {
  it.each(['failed', 'malformed'] as const)(
    'offers a retry on a %s read, without showing an empty list',
    async (mode) => {
      setup(mode)
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not load'
      )
      expect(screen.queryByText('No homepage updates yet')).toBeNull()
      await click('Retry')
      expect(await find('Edit Launch')).toBeEnabled()
    }
  )
  it('reviews the real preview and creates a published item once', async () => {
    const { writes } = setup()
    await click('New update')
    set('Headline', 'New item')
    set('Update type', 'promo')
    set('Promo code', 'EXAMPLE-CODE')
    set('Message', 'Read this on home')
    set('Destination', '/achievements')
    const preview = within(
      screen.getByRole('region', { name: 'Member preview' })
    )
    expect(preview.getByText('Read this on home')).toBeInTheDocument()
    expect(preview.getByText('EXAMPLE-CODE')).toBeInTheDocument()
    expect(preview.queryByRole('link')).toBeNull()
    await click('Review changes')
    expect(screen.getByRole('dialog')).toHaveTextContent('New item')
    expect(writes).not.toHaveBeenCalled()
    accept('Publish update')
    await find('Edit New item')
    expect(writes).toHaveBeenCalledExactlyOnceWith(
      '/api/admin/carousel',
      'POST',
      null,
      expect.objectContaining({
        title: 'New item',
        promo_code: 'EXAMPLE-CODE',
        link_url: '/achievements',
        item_type: 'promo',
        is_active: true
      })
    )
    expect(writes.mock.calls[0]?.[3]).not.toHaveProperty(
      'display_duration_seconds'
    )
  })
  it('keeps the draft and explains invalid fields before sending anything', async () => {
    const { writes } = setup()
    await click('New update')
    set('Headline', '  ')
    await click('Review changes')
    expect(screen.getByRole('alert')).toHaveTextContent(/headline/i)
    set('Headline', 'Keep this')
    set('Destination', 'not a destination')
    await click('Review changes')
    expect(screen.getByRole('alert')).toHaveTextContent(/link|destination/i)
    set('Destination', '')
    set('Starts', '2099-02-11T10:00')
    set('Ends', '2099-02-11T09:59')
    await click('Review changes')
    expect(screen.getByRole('alert')).toHaveTextContent(/after/i)
    await click('Cancel edit')
    accept('Cancel')
    expect(screen.getByLabelText('Headline')).toHaveValue('Keep this')
    await click('Cancel edit')
    accept('Discard draft')
    expect(writes).not.toHaveBeenCalled()
    expect(await find('New update')).toBeEnabled()
  })
  it('confirms and checks visibility changes against the exact revision', async () => {
    const { writes } = setup()
    await click('Hide Launch')
    accept('Cancel')
    expect(writes).not.toHaveBeenCalled()
    await click('Hide Launch')
    accept('Hide update')
    expect(await find('Show Launch')).toBeVisible()
    expect(writes).toHaveBeenCalledExactlyOnceWith(
      '/api/admin/carousel/item-1',
      'PUT',
      JSON.stringify(ITEM.updated_at),
      { is_active: false }
    )
  })
  it('requires a named deletion review and removes only the confirmed item', async () => {
    const { writes } = setup('ok', [ITEM, second])
    await click('Delete Launch')
    expect(screen.getByRole('dialog')).toHaveTextContent('Launch')
    accept('Delete update')
    await waitFor(() => expect(screen.queryByText('Launch')).toBeNull())
    expect(await find('Edit Second')).toBeEnabled()
    expect(writes).toHaveBeenCalledExactlyOnceWith(
      '/api/admin/carousel/item-1',
      'DELETE',
      JSON.stringify(ITEM.updated_at),
      null
    )
  })
  it('updates priority and restores the same order as the briefing', async () => {
    setup('ok', [ITEM, second])
    await click('Edit Second')
    set('Priority', '20')
    await click('Review changes')
    accept('Save changes')
    await find('Edit Second')
    expect(
      screen.getAllByRole('button', { name: /^Edit / })[0]
    ).toHaveAccessibleName('Edit Second')
  })
  it('preserves a conflicting draft next to the current item without overwriting', async () => {
    const { writes } = setup('stale')
    await click('Edit Launch')
    set('Headline', 'My draft')
    await click('Review changes')
    accept('Save changes')
    expect(await screen.findByText('A newer revision')).toBeInTheDocument()
    expect(screen.getByLabelText('Headline')).toHaveValue('My draft')
    expect(
      screen.getByRole('button', { name: 'Review changes' })
    ).toBeDisabled()
    await click('Keep as new draft')
    expect(screen.getByLabelText('Headline')).toHaveValue('My draft')
    expect(screen.getByLabelText('Show on homepage')).not.toBeChecked()
    expect(writes).toHaveBeenCalledTimes(1)
  })
  it.each(['denied', 'unknown'] as const)(
    'keeps a rejected or uncertain %s draft without reporting success',
    async (mode) => {
      setup(mode)
      await click('New update')
      set('Headline', 'Keep this')
      await click('Review changes')
      accept('Publish update')
      expect(await screen.findByRole('alert')).toHaveTextContent(
        mode === 'denied' ? /could not save/i : /could not confirm/i
      )
      expect(screen.getByLabelText('Headline')).toHaveValue('Keep this')
      expect(screen.queryByText(/Unexpected service detail/)).toBeNull()
    }
  )
  it('prevents duplicate posting during a pending confirmation', async () => {
    const { writes, release } = setup('slow')
    await click('New update')
    set('Headline', 'Example')
    await click('Review changes')
    const send = within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Publish update'
    })
    fireEvent.click(send)
    fireEvent.click(send)
    expect(writes).toHaveBeenCalledTimes(1)
    await act(async () => release())
    expect(await find('Edit Example')).toBeEnabled()
  })
  it('offers manual copying if the clipboard rejects a promo code', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }
    })
    setup('ok', [promo])
    await click('Copy promo code')
    expect(await screen.findByText(/Could not copy/)).toBeInTheDocument()
    expect(screen.queryByText('Copied')).toBeNull()
  })
})

describe('Briefing publication windows', () => {
  const now = Date.parse('2026-11-07T13:10:00Z')
  it('preserves an untouched timestamp including its time zone and fractional seconds', () => {
    const scheduled = {
      ...ITEM,
      starts_at: '2026-11-09T16:37:50.78017+03:00',
      expires_at: '2026-11-10T09:15:29.60472+01:00'
    }
    const draft = toDraft(scheduled)
    expect(draft.starts_at).toBe(localDateInput(scheduled.starts_at))
    expect(prepareUpdate(draft, scheduled, now)).toMatchObject({
      data: { starts_at: scheduled.starts_at, expires_at: scheduled.expires_at }
    })
    const edited = prepareUpdate(
      {
        ...draft,
        starts_at: '2026-11-08T17:30',
        item_type: 'news',
        promo_code: 'OLD'
      },
      scheduled,
      now
    )
    expect(edited).toMatchObject({
      data: {
        starts_at: new Date(2026, 10, 8, 17, 30).toISOString(),
        promo_code: null
      }
    })
  })
  it('classifies the first ten visible entries after excluding scheduled, expired and hidden records', () => {
    const entries = [
      { ...ITEM, id: 'future', starts_at: new Date(now + 1).toISOString() },
      { ...ITEM, id: 'expired', expires_at: new Date(now).toISOString() },
      { ...ITEM, id: 'hidden', is_active: false },
      ...Array.from({ length: 11 }, (_, index) => ({
        ...ITEM,
        id: 'entry-' + index,
        priority: index
      }))
    ]
    const list = publicationList(entries, now)
    const status = (id: string) =>
      list.find((row) => row.item.id === id)?.status
    expect(list.filter((row) => row.status === 'On home')).toHaveLength(10)
    expect(status('future')).toBe('Scheduled')
    expect(status('expired')).toBe('Expired')
    expect(status('hidden')).toBe('Hidden')
    expect(status('entry-0')).toBe('Waiting')
    expect(list[0]?.item.id).toBe('entry-10')
  })
})

describe('getCarouselTimeRemaining', () => {
  it('formats future and expired deadlines deterministically', () => {
    const now = new Date('2026-08-19T12:00:00Z')
    expect(getCarouselTimeRemaining('2026-08-20T14:30:00Z', now)).toBe(
      '1d 2h remaining'
    )
    expect(getCarouselTimeRemaining('2026-08-19T11:59:00Z', now)).toBe(
      'Expired'
    )
  })
})
