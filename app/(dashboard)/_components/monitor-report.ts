import type { TelemetryResponse } from '@/app/api/health/telemetry/route'

export type MonitorReport = {
  checkedAt: string
  lastSync: string | null
  total: number
  failed: number
}

export const refreshInterval = 5 * 60 * 1000
export const requestTimeout = 15_000

function syncInstant(raw: string): string | null {
  // The source is timestamptz. A date without an offset depends on the browser.
  if (
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(
      raw
    )
  )
    return null
  const date = raw.slice(0, 10)
  const day = new Date(date + 'T00:00:00Z')
  if (
    !Number.isFinite(day.getTime()) ||
    day.toISOString().slice(0, 10) !== date
  )
    return null
  const stamp = Date.parse(raw)
  return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null
}

function count(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
}

export function parseReport(
  value: unknown,
  checkedAt: string
): MonitorReport | null {
  if (!value || typeof value !== 'object') return null
  const {
    api_calls_24h: total,
    errors_24h: failed,
    last_poll_at: raw
  } = value as Partial<TelemetryResponse>
  // The counts come from separate reads. Reject an inconsistent pair instead
  // of clamping it to a plausible percentage.
  if (!count(total) || !count(failed) || failed > total) return null
  const lastSync = typeof raw === 'string' ? syncInstant(raw) : null
  if (raw !== null && !lastSync) return null
  return { total, failed, lastSync, checkedAt }
}
export function isCurrent(report: MonitorReport, now: number) {
  const age = now - Date.parse(report.checkedAt)
  return age >= 0 && age < refreshInterval
}
export function failureRate(failed: number, total: number) {
  if (total === 0) return '—'
  if (failed === 0) return '0%'
  if (failed === total) return '100%'
  const n = (100 * failed) / total
  if (n < 0.1) return '<0.1%'
  if (n > 99.9) return '>99.9%'
  return String(Math.round(n * 10) / 10) + '%'
}

const numbers = new Intl.NumberFormat('en-US')
export function formatCount(value: number) {
  return numbers.format(value)
}

const stamp = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC'
})
export function reportTime(iso: string) {
  return stamp.format(Date.parse(iso)) + ' UTC'
}

export function reportCsv(report: MonitorReport) {
  return (
    'scope,checked_at_utc,latest_successful_sync_utc,filtered_webhook_logs_24h,failed_webhook_logs_24h\r\n' +
    [
      'all_guilds',
      report.checkedAt,
      report.lastSync,
      report.total,
      report.failed
    ].join(',') +
    '\r\n'
  )
}
