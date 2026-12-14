import { describe, expect, it } from 'vitest'
import {
  parseReport,
  failureRate,
  reportCsv,
  isCurrent
} from '@/app/(dashboard)/_components/monitor-report'
const checkedAt = '2026-10-15T10:30:00.000Z'
const valid = {
  last_poll_at: '2026-10-15T12:23:03.252726+02:00',
  poll_cadence_seconds: 60,
  api_calls_24h: 1800,
  errors_24h: 9
}

describe('Webhook health', () => {
  it('normalizes only the two measured counts and latest recorded successful sync', () => {
    expect(parseReport(valid, checkedAt)).toEqual({
      total: 1800,
      failed: 9,
      lastSync: '2026-10-15T10:23:03.252Z',
      checkedAt
    })
  })
  it('keeps a measured zero separate from no data', () => {
    expect(
      parseReport(
        { ...valid, api_calls_24h: 0, errors_24h: 0, last_poll_at: null },
        checkedAt
      )
    ).toEqual({ total: 0, failed: 0, lastSync: null, checkedAt })
    expect(failureRate(0, 0)).toBe('—')
    expect(failureRate(0, 3)).toBe('0%')
    expect(failureRate(123, 123)).toBe('100%')
    expect(failureRate(1, 100000)).toBe('<0.1%')
    expect(failureRate(99999, 100000)).toBe('>99.9%')
    expect(failureRate(1, 3)).toBe('33.3%')
  })
  it('rejects malformed, missing and contradictory readings', () => {
    for (const item of [
      null,
      undefined,
      [],
      {},
      'pending',
      { ...valid, last_poll_at: 'invalid' },
      { ...valid, last_poll_at: '2026-02-30T10:20:00.000Z' },
      { ...valid, last_poll_at: '2026-01-01' },
      { ...valid, last_poll_at: undefined },
      { ...valid, api_calls_24h: '2300' },
      { ...valid, errors_24h: -1 },
      { ...valid, errors_24h: 0.1 },
      { ...valid, api_calls_24h: 0 },
      { ...valid, errors_24h: 1801 },
      { ...valid, api_calls_24h: Number.MAX_SAFE_INTEGER + 1 }
    ]) {
      expect(parseReport(item, checkedAt)).toBeNull()
    }
  })
  it('exports a single snapshot without raw response fields or a nominal interval', () => {
    const snapshot = parseReport(
      { ...valid, private_label: 'Synthetic label' },
      checkedAt
    )!
    expect(reportCsv(snapshot)).toBe(
      'scope,checked_at_utc,latest_successful_sync_utc,filtered_webhook_logs_24h,failed_webhook_logs_24h\r\nall_guilds,2026-10-15T10:30:00.000Z,2026-10-15T10:23:03.252Z,1800,9\r\n'
    )
    expect(reportCsv({ ...snapshot, lastSync: null })).toContain('Z,,1800,9')
  })
  it('expires an old snapshot even when the page timer has been suspended', () => {
    const snapshot = parseReport(valid, checkedAt)!
    const at = Date.parse(checkedAt)
    expect(isCurrent(snapshot, at)).toBe(true)
    expect(isCurrent(snapshot, at - 1)).toBe(false)
    expect(isCurrent(snapshot, at + 300000)).toBe(false)
  })
})
