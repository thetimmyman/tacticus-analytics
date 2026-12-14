'use client'

import { useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  Clock3,
  Download,
  RefreshCw,
  Settings2
} from 'lucide-react'
import { Button, PageHeader, Panel, Stat } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import {
  failureRate,
  formatCount,
  isCurrent,
  reportCsv,
  reportTime,
  type MonitorReport
} from '../_components/monitor-report'
import { useMonitorReport } from '../_components/useMonitorReport'

const action =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 py-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'
function saveCsv(report: MonitorReport) {
  const file = new Blob([reportCsv(report)], { type: 'text/csv;charset=utf-8' })
  const href = URL.createObjectURL(file)
  const link = document.createElement('a')
  try {
    link.href = href
    link.download =
      'all-guilds-webhook-logs-' + report.checkedAt.slice(0, 10) + '.csv'
    document.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  }
}

function LogBreakdown({ report }: { report: MonitorReport }) {
  const { total, failed } = report
  const other = total - failed
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {total > 0 && (
          <div className="relative grid size-24 shrink-0 place-items-center sm:size-28">
            <svg
              viewBox="0 0 100 100"
              aria-hidden="true"
              className="absolute inset-0 size-full -rotate-90"
              strokeWidth="9"
              fill="none"
            >
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke="var(--primary)"
                opacity=".78"
              />
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke="var(--danger)"
                pathLength="100"
                strokeDasharray={(failed / total) * 100 + ' 100'}
              />
            </svg>
            <div className="text-center">
              <span className="block text-xs text-secondary-wh40k">Failed</span>
              <span className="text-base font-bold tabular-nums text-primary-wh40k sm:text-lg">
                {failureRate(failed, total)}
              </span>
            </div>
          </div>
        )}
        <div className="grid min-w-0 flex-1 basis-32 grid-cols-1 gap-x-2 gap-y-2 min-[365px]:grid-cols-2 sm:grid-cols-3 sm:gap-x-5">
          <Stat
            label="Total logs"
            value={formatCount(total)}
            size="lg"
            className="max-sm:col-span-full"
          />
          <Stat
            label={
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full bg-(--danger)"
                />
                Failed logs
              </span>
            }
            value={formatCount(failed)}
            size="lg"
          />
          <Stat
            label={
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full bg-(--primary) opacity-80"
                />
                Other logs
              </span>
            }
            value={formatCount(other)}
            size="lg"
          />
        </div>
      </div>
      <p className="text-sm leading-relaxed text-primary-wh40k">
        {total === 0
          ? 'No webhook logs matched in this period. A failure rate needs at least one entry.'
          : 'Other logs are entries without a failed status. They don’t confirm delivery.'}
      </p>
      <p className="text-xs leading-relaxed text-secondary-wh40k">
        Counts exclude suppressed entries and manual overrides.
      </p>
    </div>
  )
}

function Snapshot({ report }: { report: MonitorReport }) {
  return (
    <div className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Panel
        title="Webhook logs"
        headingLevel={2}
        meta="All guilds · Past 24 hours"
      >
        <LogBreakdown report={report} />
      </Panel>
      <Panel
        title="Latest successful sync"
        headingLevel={2}
        meta="Across all guilds"
      >
        <div className="space-y-3">
          <p className="flex items-start gap-2 text-base font-semibold tabular-nums text-primary-wh40k">
            <Clock3 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            {report.lastSync ? (
              <time dateTime={report.lastSync}>
                {reportTime(report.lastSync)}
              </time>
            ) : (
              'No successful sync recorded'
            )}
          </p>
          <p className="text-sm leading-relaxed text-secondary-wh40k">
            Your guild may have synced at a different time. Check its connection
            under Integrations in guild settings.
          </p>
          <Link
            href="/error-codes#SYNC_FAILED"
            prefetch={false}
            className={action}
          >
            Sync help <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </Panel>
    </div>
  )
}

export function ErrorMonitoringDashboard() {
  const { report, phase, refresh } = useMonitorReport()
  const [notice, setNotice] = useState('')
  const pending = phase === 'checking'
  const failed = phase === 'denied' || phase === 'unavailable'
  function download() {
    if (!report || phase !== 'ready') return
    if (!isCurrent(report, Date.now())) {
      setNotice(
        'Refreshing the snapshot. Export again when the new counts arrive.'
      )
      refresh()
      return
    }
    try {
      saveCsv(report)
      setNotice('CSV requested. Check your browser downloads.')
    } catch {
      setNotice(
        'Couldn’t start the download. Check browser permissions and try again.'
      )
    }
  }
  return (
    <div className="mx-auto max-w-6xl space-y-(--kit-gap)">
      <PageHeader
        title="Webhook health"
        description="Discord webhook logs across all guilds. Updates every five minutes while this page is visible."
        actions={
          <>
            <Button
              variant="outline"
              type="button"
              className="min-h-11 gap-2 px-3 text-sm"
              onClick={() => {
                if (!pending) {
                  setNotice('')
                  refresh()
                }
              }}
              aria-disabled={pending}
            >
              <RefreshCw
                className={
                  'size-4 shrink-0 ' +
                  (pending ? 'motion-safe:animate-spin' : '')
                }
                aria-hidden="true"
              />
              {failed ? 'Retry' : 'Refresh'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2 px-3 text-sm"
              disabled={phase !== 'ready'}
              onClick={download}
            >
              <Download className="size-4 shrink-0" aria-hidden="true" />
              Export summary
            </Button>
          </>
        }
      />
      <div
        role="status"
        aria-atomic="true"
        className={
          'space-y-1 text-sm text-primary-wh40k ' +
          (failed
            ? 'rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)'
            : '')
        }
      >
        {pending && (
          <p>{report ? 'Checking for new data…' : 'Loading webhook counts…'}</p>
        )}
        {phase === 'denied' && (
          <p>
            Access to this report is unavailable. Check your sign-in and retry.
          </p>
        )}
        {phase === 'unavailable' && (
          <p>
            {report
              ? 'Refresh failed. Showing the previous snapshot. Retry to enable export.'
              : 'Couldn’t load the report. Retry or check service status.'}
          </p>
        )}
        {report && (
          <p className="text-xs text-secondary-wh40k">
            Checked{' '}
            <time dateTime={report.checkedAt}>
              {reportTime(report.checkedAt)}
            </time>
          </p>
        )}
        {notice && <p>{notice}</p>}
      </div>
      {report && <Snapshot report={report} />}
      <Panel title="Missing a guild message?" headingLevel={2}>
        <p className="max-w-prose text-sm leading-relaxed text-primary-wh40k">
          Check the intended Discord channel before sending again. If the
          message is missing, check the destination and event in your guild
          settings.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/guild-settings" prefetch={false} className={action}>
            <Settings2 className="size-4" aria-hidden="true" />
            Guild settings
          </Link>
          <Link
            href="/error-codes#DISCORD_API_FAILURE"
            prefetch={false}
            className={action}
          >
            <BookOpen className="size-4" aria-hidden="true" />
            Discord error help
          </Link>
          <Link href="/status" prefetch={false} className={action}>
            <CircleHelp className="size-4" aria-hidden="true" />
            Service status
          </Link>
        </div>
      </Panel>
    </div>
  )
}
