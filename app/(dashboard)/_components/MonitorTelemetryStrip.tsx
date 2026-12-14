'use client'

import { useId, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ArrowRight, Activity, ChevronDown } from 'lucide-react'
import { ChromeLink } from '@/app/components/navigation/ChromeLink'
import { useMonitorReport } from './useMonitorReport'
import { formatCount, reportTime } from './monitor-report'

export default function MonitorTelemetryStrip() {
  // The full report owns the request on this page. Don't show a second
  // independently timed set of counts in its footer.
  const path = usePathname()
  if (path === '/error-monitoring' || path === '/error-monitoring/') return null
  return <PlatformSummary />
}

function PlatformSummary() {
  const { report, phase } = useMonitorReport()
  const [expanded, setExpanded] = useState(false)
  const details = useId()
  if (!report || phase === 'denied' || phase === 'unavailable') return null
  return (
    <section
      aria-label="Platform activity"
      className="border-t border-(--card-border) bg-(--bg-secondary)"
    >
      <div className="mx-auto max-w-7xl px-3 py-2 sm:px-6 lg:px-8">
        <div className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 md:grid-cols-[auto_1fr_auto] lg:gap-x-5">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={details}
            onClick={() => setExpanded((v) => !v)}
            className="flex min-h-11 items-center gap-2 justify-self-start rounded-md text-sm font-semibold text-primary-wh40k underline-offset-4 hover:underline"
          >
            <Activity aria-hidden="true" className="size-4 shrink-0" />
            All guilds
            <span className="sr-only">activity details</span>
            <ChevronDown
              aria-hidden="true"
              className={'size-4 shrink-0 ' + (expanded ? 'rotate-180' : '')}
            />
          </button>
          <dl className="col-span-2 flex min-w-0 flex-wrap gap-x-3 gap-y-2 text-xs md:col-span-1 md:justify-around">
            <div className="basis-full sm:basis-auto">
              <dt className="text-secondary-wh40k">Latest successful sync</dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-primary-wh40k">
                {report.lastSync ? (
                  <time dateTime={report.lastSync}>
                    {reportTime(report.lastSync)}
                  </time>
                ) : (
                  'None recorded'
                )}
              </dd>
            </div>
            <div className="flex min-w-0 flex-col max-sm:flex-1">
              <dt className="text-secondary-wh40k">Webhook logs (24h)</dt>
              <dd className="mt-auto pt-0.5 text-sm font-semibold tabular-nums wrap-anywhere text-primary-wh40k">
                {formatCount(report.total)}
              </dd>
            </div>
            <div className="flex min-w-0 flex-col max-sm:flex-1">
              <dt className="text-secondary-wh40k">
                Failed webhook logs (24h)
              </dt>
              <dd className="mt-auto pt-0.5 text-sm font-semibold tabular-nums wrap-anywhere text-primary-wh40k">
                {formatCount(report.failed)}
              </dd>
            </div>
          </dl>
          <ChromeLink
            href="/status"
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-primary-wh40k underline-offset-4 hover:underline max-md:col-start-2 max-md:row-start-1"
          >
            Service status
            <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </ChromeLink>
        </div>
        <div
          hidden={!expanded}
          id={details}
          className="mt-2 space-y-1.5 border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k"
        >
          <p>
            Activity covers all guilds. Webhook logs exclude suppressed entries
            and manual overrides. They don’t confirm individual deliveries.
          </p>
          <dl className="flex flex-wrap gap-x-4 gap-y-1">
            <div className="flex flex-wrap gap-x-1.5">
              <dt>Checked</dt>
              <dd className="font-medium text-primary-wh40k">
                <time dateTime={report.checkedAt}>
                  {reportTime(report.checkedAt)}
                </time>
              </dd>
            </div>
            <div className="flex gap-1.5">
              <dt>Cadence</dt>
              <dd className="font-medium text-primary-wh40k">Unavailable</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
