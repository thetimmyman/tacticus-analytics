import { beforeEach, expect, it, vi } from 'vitest'
import { createDirectClient } from '@/app/lib/network/direct-supabase'
import {
  edgeResetRefusal,
  pausedForReset
} from '@/app/lib/network/reset-window'
import {
  ProviderAdmissionError,
  ProviderResetWindowError
} from '@/supabase/functions/_shared/provider-admission'
import { providerResetPause } from '@/supabase/functions/_shared/provider-reset-window'
import {
  errorResponse,
  providerHoldResponse,
  providerRefusalResponse
} from '@/supabase/functions/_shared/response-helpers'

const edge = vi.hoisted(() => ({ fetch: vi.fn() }))

vi.mock('@/app/lib/network/undici-agent', () => ({
  getSharedFetch: () => edge.fetch
}))
vi.unmock('@/supabase/functions/_shared/provider-reset-window')

const SECOND = 1000
const MINUTE = 60 * SECOND
const DAY = 24 * 60 * MINUTE
const WINDOW = 10 * MINUTE

beforeEach(() => {
  edge.fetch.mockReset()
})

const pauseAt = (
  time: string,
  options: { setting?: string; endsWithinMs?: number } = {}
) => providerResetPause({ now: Date.parse(time), ...options })

it.each([
  ['2026-12-22T23:55:00.000Z', WINDOW],
  ['2026-12-22T23:59:59.000Z', 5 * MINUTE + SECOND],
  ['2026-12-23T00:00:00.000Z', 5 * MINUTE],
  ['2026-12-23T00:04:59.000Z', SECOND],
  ['2026-12-23T00:04:59.999Z', 1]
])('refuses even the shortest request at %s', (time, waitMs) => {
  expect(pauseAt(time, { endsWithinMs: 1 })).toEqual({
    waitMs,
    windowMs: WINDOW
  })
})

it('reopens at exactly 00:05', () => {
  expect(pauseAt('2026-12-23T00:05:00.000Z')).toBeNull()
})

it('lets a bounded request start only when it ends before the window opens', () => {
  const time = '2026-12-22T23:54:59.000Z'
  expect(pauseAt(time, { endsWithinMs: 999 })).toBeNull()
  expect(pauseAt(time, { endsWithinMs: 1000 })).toEqual({
    waitMs: SECOND + WINDOW,
    windowMs: WINDOW
  })
})

// Its end is unknown then, so only the window itself can refuse it.
it.each([undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
  'invents no deadline when the limit is %s',
  (endsWithinMs) => {
    expect(pauseAt('2026-12-22T23:54:59.999Z', { endsWithinMs })).toBeNull()
    expect(pauseAt('2026-12-22T23:55:00.000Z', { endsWithinMs })).toEqual({
      waitMs: WINDOW,
      windowMs: WINDOW
    })
  }
)

it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
  'refuses when the clock reads %s',
  (now) => {
    const pause = { waitMs: WINDOW, windowMs: WINDOW }
    expect(providerResetPause({ now })).toEqual(pause)
    expect(providerResetPause({ now, endsWithinMs: 1 })).toEqual(pause)
  }
)

it('skips repeated work while the clock gives no time', () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Number.NaN)
  const paused = pausedForReset()
  clock.mockRestore()
  expect(paused).toBe(true)
})

it.each([
  ['by default', undefined, 5],
  ['with a wider setting', '23:30-00:30', 30],
  ['with a setting that misses them', '11:58-12:03', 5]
])(
  'covers every midnight through leap days, month ends and year ends %s',
  (_name, setting, minutes) => {
    const reach = minutes * MINUTE
    const wrong: string[] = []
    const days = new Set<string>()
    for (
      let midnight = Date.UTC(2026, 0, 1);
      midnight < Date.UTC(2033, 0, 1);
      midnight += DAY
    ) {
      const paused = (offset: number) =>
        providerResetPause({
          now: midnight + offset,
          setting,
          endsWithinMs: 1
        }) !== null
      const day = new Date(midnight).toISOString().slice(0, 10)
      days.add(day)
      const closed = [-reach, -1, 0, reach - 1].every(paused)
      const open = ![-reach - 2, reach, 12 * 60 * MINUTE].some(paused)
      if (!closed || !open) wrong.push(day)
    }
    expect(wrong).toEqual([])
    expect([...days]).toEqual(
      expect.arrayContaining(['2028-02-29', '2032-02-29', '2027-01-01'])
    )
  }
)

// The same UTC minute has a different local time after each clock change.
it.each([
  ['New York, the evening before spring change', '2026-03-07T18:55:00-05:00'],
  ['New York, the evening of spring change', '2026-03-08T19:55:00-04:00'],
  ['New York, the evening before autumn change', '2026-10-31T19:55:00-04:00'],
  ['New York, the evening of autumn change', '2026-11-01T18:55:00-05:00'],
  ['London, the night before spring change', '2026-03-28T23:55:00+00:00'],
  ['London, the night after spring change', '2026-03-30T00:55:00+01:00'],
  ['Kathmandu', '2026-06-15T05:40:00+05:45'],
  ['Kiritimati', '2026-06-15T13:55:00+14:00']
])('keeps to UTC for local times: %s', (_place, opens) => {
  const start = Date.parse(opens)
  const paused = (now: number, setting?: string) =>
    providerResetPause({ now, setting, endsWithinMs: 1 }) !== null
  expect(paused(start - 2)).toBe(false)
  expect(paused(start)).toBe(true)
  expect(paused(start + WINDOW - 1)).toBe(true)
  expect(paused(start + WINDOW)).toBe(false)

  const wider = '23:30-00:30'
  expect(paused(start - 25 * MINUTE - 2, wider)).toBe(false)
  expect(paused(start - 25 * MINUTE, wider)).toBe(true)
  expect(paused(start + 35 * MINUTE - 1, wider)).toBe(true)
  expect(paused(start + 35 * MINUTE, wider)).toBe(false)
})

it('waits out a wider window and keeps timed requests clear of it', () => {
  const setting = '23:30-00:30'
  const windowMs = 60 * MINUTE
  const time = '2026-12-22T23:29:59.000Z'
  expect(pauseAt(time, { setting, endsWithinMs: 999 })).toBeNull()
  expect(pauseAt(time, { setting, endsWithinMs: 1000 })).toEqual({
    waitMs: SECOND + windowMs,
    windowMs
  })
  expect(pauseAt('2026-12-23T00:00:00Z', { setting })).toEqual({
    waitMs: 30 * MINUTE,
    windowMs
  })
})

it('lets no setting uncover the agreed window or pause for over an hour', () => {
  const agreed = [
    '2026-12-22T23:55:00.000Z',
    '2026-12-22T23:59:59.999Z',
    '2026-12-23T00:00:00.000Z',
    '2026-12-23T00:04:59.999Z'
  ].map((time) => Date.parse(time))
  const clock = (minute: number) =>
    new Date(minute * MINUTE).toISOString().slice(11, 16)
  const wrong: string[] = []
  for (let start = 0; start < 24 * 60; start++)
    for (let length = 0; length <= 61; length++) {
      const setting = `${clock(start)}-${clock(start + length)}`
      const held = agreed.every((now) => {
        const pause = providerResetPause({ now, setting })
        return pause !== null && pause.windowMs <= 60 * MINUTE
      })
      if (!held) wrong.push(setting)
    }
  expect(wrong.slice(0, 5)).toEqual([])
})

it.each([
  ['nothing', undefined],
  ['an empty value', ''],
  ['an off switch', 'off'],
  ['a missing end', '23:55'],
  ['a time that does not exist', '24:00-00:05'],
  ['no length', '23:55-23:55'],
  ['more than an hour', '22:00-23:30'],
  ['seconds', '23:55:00-00:05:00']
])('keeps the default window for %s', (_reason, setting) => {
  expect(pauseAt('2026-12-22T22:30:00Z', { setting })).toBeNull()
  expect(pauseAt('2026-12-23T00:00:00Z', { setting })).toEqual({
    waitMs: 5 * MINUTE,
    windowMs: WINDOW
  })
})

it('carries a refusal from an edge function to the app unchanged', async () => {
  const refusal = new ProviderResetWindowError(
    new Date('2026-12-23T00:05:00Z'),
    642
  )
  const text = await providerRefusalResponse(refusal, {
    path: 'modular'
  }).text()
  for (const answer of [text, JSON.parse(text)]) {
    const received = edgeResetRefusal(answer)
    expect(received).toBeInstanceOf(ProviderResetWindowError)
    expect(received?.notice).toBe(refusal.notice)
    expect(received?.queueDelaySeconds()).toBe(642)
  }
})

it.each([
  ['a refusal', 503, { success: false }],
  ['a run stopped partway', 200, { success: false, stats: { failed: 1 } }]
])('reads the marker of an edge call: %s', async (_name, status, body) => {
  edge.fetch.mockResolvedValue(
    Response.json(
      {
        ...body,
        retry_after_seconds: 642,
        reset_pause_until: '2026-12-23T00:05:00.000Z'
      },
      { status }
    )
  )
  const { resetRefusal } = await createDirectClient().invoke('synthetic')
  expect(resetRefusal).toBeInstanceOf(ProviderResetWindowError)
  expect(resetRefusal?.queueDelaySeconds()).toBe(642)
  expect(edge.fetch).toHaveBeenCalledTimes(1)
})

it('finds no refusal in an ordinary edge answer', async () => {
  edge.fetch.mockResolvedValue(Response.json({ success: true }))
  expect(await createDirectClient().invoke('synthetic')).toEqual({
    data: { success: true },
    error: null
  })
})

it.each([
  ['a provider rate limit', () => providerHoldResponse(900)],
  [
    'another refusal of our own',
    () => providerRefusalResponse(new ProviderAdmissionError(30))
  ],
  ['an ordinary failure', () => errorResponse('synthetic failure', 500)],
  ['a page that is not JSON', () => new Response('<html>')],
  [
    'an unreadable time',
    () => Response.json({ reset_pause_until: 'later', retry_after_seconds: 1 })
  ]
])('does not mistake %s for the daily pause', async (_name, answer) => {
  expect(edgeResetRefusal(await answer().text())).toBeUndefined()
})

it.each([null, undefined, 7, {}])('reads %s as no refusal', (answer) => {
  expect(edgeResetRefusal(answer)).toBeUndefined()
})
