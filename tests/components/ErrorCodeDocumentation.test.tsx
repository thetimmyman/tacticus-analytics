import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { ErrorCodes } from '@tacticus/app-core/error-handler'
import { ApiErrorCode } from '@tacticus/app-core/api-errors'
import { ErrorCode, LEGACY_STATUS_BY_CODE } from '@/app/lib/errors/AppError'
import { ErrorCodeDocumentation } from '@/app/(dashboard)/error-codes/ErrorCodeDocumentation'
import {
  entries,
  findEntries,
  resolveCode
} from '@/app/(dashboard)/error-codes/error-reference'

const search = () => screen.getByRole('searchbox', { name: 'Find an error' })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const change = (value: string) =>
  fireEvent.change(search(), { target: { value } })
const locationBefore = window.location.href
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
afterEach(() => {
  window.history.replaceState(null, '', locationBefore)
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
  vi.restoreAllMocks()
})

describe('Error code reference', () => {
  it('covers each declared name once with a clear meaning and a recovery step', () => {
    const names = new Set([
      ...Object.keys(ErrorCodes),
      ...Object.values(ApiErrorCode),
      ...Object.keys(LEGACY_STATUS_BY_CODE),
      ...Object.keys(ErrorCode).filter((name) => !/^\d+$/.test(name))
    ])
    expect(entries.map((row) => row.code).sort()).toEqual(
      Array.from(names).sort()
    )
    for (const row of entries) {
      expect(row.meaning.length).toBeGreaterThan(10)
      expect(row.next.length).toBeGreaterThan(15)
      expect(resolveCode(row.code)?.code).toBe(row.code)
      if (row.number)
        expect(resolveCode(String(row.number))?.code).toBe(row.code)
    }
  })
  it('distinguishes confirmation errors from unconfirmed changes and empty results from failed loads', () => {
    expect(resolveCode('ACCOUNT_DELETE_VALIDATION')?.meaning).toMatch(
      /confirmation/i
    )
    expect(resolveCode('ACCOUNT_DELETE_FAILED')?.next).toMatch(
      /before repeating/i
    )
    expect(resolveCode('UPCOMING_ASSIGNMENTS_EMPTY')?.meaning).toMatch(
      /no upcoming/i
    )
    expect(resolveCode('UPCOMING_ASSIGNMENTS_FAILED')?.meaning).toMatch(/load/i)
    expect(resolveCode('API_KEY_SAVE_FAILED')?.meaning).not.toEqual(
      resolveCode('API_KEY_LOAD_FAILED')?.meaning
    )
  })

  it('keeps numeric application codes distinct from possible HTTP response statuses', () => {
    expect(findEntries('4002').map((r) => r.code)).toEqual(['DATABASE_ERROR'])
    expect(findEntries('HTTP 403').map((r) => r.code)).toContain('FORBIDDEN')
    expect(findEntries('403').map((r) => r.code)).not.toContain('RATE_LIMITED')
    expect(findEntries('fetch-failed')[0]?.code).toBe('FETCH_FAILED')
    expect(findEntries('  api   key ')[0]?.code).toContain('API_KEY')
    expect(findEntries('already arrived').map((r) => r.code)).toContain(
      'DISCORD_MESSAGE_FAILED'
    )
    expect(resolveCode('UNKNOWN_NEW_CODE')).toBeUndefined()
    expect(resolveCode('constructor')).toBeUndefined()
  })
  it('keeps direct links outside the initial results reachable and follows history', async () => {
    window.history.replaceState(null, '', '#WEBHOOK_URL_INVALID')
    render(<ErrorCodeDocumentation />)
    const current = await screen.findByRole('button', {
      name: /WEBHOOK_URL_INVALID/
    })
    expect(current).toHaveFocus()
    expect(current).toHaveAttribute('aria-expanded', 'true')
    window.history.replaceState(null, '', '#4002')
    fireEvent(window, new Event('hashchange'))
    await waitFor(() => expect(button(/DATABASE_ERROR/)).toHaveFocus())
    expect(button(/DATABASE_ERROR/)).toHaveAttribute('aria-expanded', 'true')
    window.history.replaceState(null, '', '#not-a-known-entry')
    fireEvent(window, new Event('hashchange'))
    expect(screen.queryByRole('button', { expanded: true })).toBeNull()
  })
  it('shows more codes, searches without putting the query into a URL and clears both filters', async () => {
    render(<ErrorCodeDocumentation />)
    const before = screen.getAllByRole('listitem').length
    fireEvent.click(button(/Show more/))
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(before)
    change('4002')
    expect(button(/DATABASE_ERROR/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Topic'), {
      target: { value: 'Sign-in and access' }
    })
    expect(screen.getByText('No matching codes')).toBeTruthy()
    expect(location.href).not.toContain('4002')
    fireEvent.click(button('Reset'))
    expect(search()).toHaveFocus()
    expect(search()).toHaveValue('')
    expect(screen.getByLabelText('Topic')).toHaveValue('')
  })
  it('allows manual copy and links to a single entry without the current search parameters', async () => {
    const writeText = vi
      .fn()
      .mockRejectedValueOnce(new Error('Denied'))
      .mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })
    window.history.replaceState(null, '', '/error-codes?season=110')
    render(<ErrorCodeDocumentation />)
    change('  Rate Limited ')
    const control = button(/RATE_LIMITED/)
    fireEvent.click(control)
    expect(location.hash).toBe('#RATE_LIMITED')
    const region = within(screen.getByRole('region', { name: /RATE_LIMITED/ }))
    fireEvent.click(region.getByRole('button', { name: 'Copy code' }))
    expect(await region.findByText(/Could not copy/)).toBeTruthy()
    expect(writeText).toHaveBeenCalledWith('RATE_LIMITED')
    fireEvent.click(region.getByRole('button', { name: 'Copy link' }))
    expect(await region.findByText('Copied')).toBeTruthy()
    expect(writeText).toHaveBeenLastCalledWith(
      location.origin + '/error-codes#RATE_LIMITED'
    )
    fireEvent.click(control)
    expect(location.hash).toBe('')
  })
})
