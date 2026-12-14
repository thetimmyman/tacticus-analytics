import { useRef } from 'react'
import {
  Activity,
  ArrowRight,
  CalendarClock,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CircleX,
  Database,
  History,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  type LucideIcon
} from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'
import type { Report, ServiceCheck } from './status-report'

const states = {
  healthy: {
    title: 'All Systems Operational',
    short: 'Operational',
    icon: Check,
    style: 'text-(--success)'
  },
  degraded: {
    title: 'Partial Service Disruption',
    short: 'Disruption',
    icon: CircleAlert,
    style: 'text-(--warning)'
  },
  unhealthy: {
    title: 'Service Outage',
    short: 'Outage',
    icon: CircleX,
    style: 'text-(--danger)'
  },
  initial: { title: 'Checking...', icon: Activity, style: 'text-(--accent)' },
  retry: {
    title: 'Reconnecting...',
    icon: RefreshCw,
    style: 'text-(--accent)'
  },
  failed: {
    title: 'Unable to connect',
    icon: WifiOff,
    style: 'text-(--warning)'
  }
} as const

const clock = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
  timeZoneName: 'short'
})
function time(value: string) {
  return clock.format(new Date(value))
}

const services = [
  { key: 'database', label: 'Database', pass: 'Connected', icon: Database },
  {
    key: 'auth',
    label: 'Authentication',
    pass: 'Operational',
    icon: ShieldCheck
  },
  {
    key: 'calculations',
    label: 'Metrics & Token State',
    pass: 'Calculations available',
    icon: Calculator
  }
] as const

function ServiceRow({
  name,
  icon: Icon,
  pass,
  check,
  historical,
  pending
}: {
  name: string
  icon: LucideIcon
  pass: string
  check?: ServiceCheck
  historical: boolean
  pending: string
}) {
  const Indicator = historical
    ? History
    : !check
      ? Activity
      : check.status === 'pass'
        ? CheckCircle2
        : CircleAlert
  const tone =
    historical || !check
      ? 'text-secondary-wh40k'
      : check.status === 'pass'
        ? 'text-(--success)'
        : 'text-(--danger)'
  const description = check ? (check.failure ?? pass) : pending
  return (
    <article
      aria-label={name}
      className="flex min-w-0 items-center gap-2.5 px-(--kit-pad) py-3 sm:gap-4"
    >
      <div className="hidden size-10 shrink-0 place-items-center rounded-lg bg-(--hover-bg) text-secondary-wh40k min-[370px]:grid">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5 wrap-anywhere">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <h4 className="text-base font-semibold leading-tight tracking-tight">
            {name}
          </h4>
          {historical && (
            <span className="rounded-md border border-(--card-border) px-1.5 py-0.5 text-xs font-medium text-secondary-wh40k">
              Historical
            </span>
          )}
        </div>
        <p className="text-sm leading-snug text-secondary-wh40k">
          {check?.status === 'fail' && (
            <span className="sr-only">Failed. </span>
          )}
          {description}
          {historical ? ' (last known)' : ''}
        </p>
      </div>
      {check && check.duration !== null && (
        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {check.duration} ms
        </span>
      )}
      <Indicator className={'size-5 shrink-0 ' + tone} aria-hidden="true" />
    </article>
  )
}

function ReportHistory({ reports }: { reports: Report[] }) {
  if (reports.length < 2) return null
  return (
    <details className="group rounded-xl border border-(--card-border) bg-(--card-bg)">
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-2 rounded-xl px-(--kit-pad) py-2 text-sm hover:bg-(--hover-bg) [&::-webkit-details-marker]:hidden">
        <History className="size-4 text-secondary-wh40k" aria-hidden="true" />
        <span className="font-semibold">Recent reports</span>
        <span className="ml-auto text-xs text-secondary-wh40k">
          {reports.length} this visit
        </span>
        <ChevronDown
          className="size-4 group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-t border-(--card-border) px-(--kit-pad) py-2">
        <p className="mb-1.5 text-sm text-secondary-wh40k">
          Up to 10 distinct reports received on this page, newest first. Times
          show how long the service checks took.
        </p>
        <ol
          aria-label="Reports on this page"
          className="divide-y divide-(--card-border)"
        >
          {reports.map((report) => {
            const { short, style, icon: Icon } = states[report.status]
            return (
              <li
                key={report.timestamp}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm tabular-nums"
              >
                <time
                  dateTime={report.timestamp}
                  className="basis-full text-secondary-wh40k sm:basis-auto"
                >
                  {time(report.timestamp)}
                </time>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Icon aria-hidden="true" className={'size-4 ' + style} />
                  {short}
                </span>
                {report.duration !== null && (
                  <span className="ml-auto">{report.duration} ms</span>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </details>
  )
}
export function StatusReport({
  reports,
  loading,
  error,
  intervalSeconds,
  refresh
}: {
  reports: Report[]
  loading: boolean
  error: string | null
  intervalSeconds: number
  refresh: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const report = reports[0]
  const historical = Boolean(error && report)
  const state = error
    ? loading
      ? 'retry'
      : 'failed'
    : (report?.status ?? 'initial')
  const { title, icon: Indicator, style } = states[state]
  const pending = error
    ? loading
      ? 'Retrying check...'
      : 'Unavailable'
    : 'Checking...'
  return (
    <div className="mx-auto w-full max-w-3xl space-y-(--kit-gap) px-3 py-3 text-primary-wh40k sm:px-6 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold tracking-tight hover:underline sm:text-base"
        >
          <AnalyticsIcon className="size-8" />
          Tacticus Analytics
        </Link>
        <Link
          href="/faq"
          className="inline-flex min-h-11 items-center gap-1 rounded-lg text-sm font-semibold text-(--accent) hover:underline"
        >
          Help <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </header>
      <section
        aria-labelledby="service-status"
        className="space-y-(--kit-gap) rounded-2xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
      >
        <div className="flex items-center gap-3 sm:gap-5">
          <div
            aria-hidden="true"
            className={
              'grid size-14 shrink-0 place-items-center rounded-full border border-[color-mix(in_srgb,currentColor_34%,transparent)] bg-[color-mix(in_srgb,currentColor_8%,transparent)] sm:size-20 ' +
              style
            }
          >
            <div className="grid size-10 place-items-center rounded-full bg-[color-mix(in_srgb,currentColor_12%,transparent)] sm:size-14">
              <Indicator className="size-6 sm:size-8" strokeWidth={2.5} />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h1
              ref={heading}
              tabIndex={-1}
              id="service-status"
              className="text-sm font-semibold text-secondary-wh40k"
            >
              Service status
            </h1>
            <h2
              aria-live="polite"
              aria-atomic="true"
              className="text-xl font-bold leading-tight tracking-tight wrap-anywhere sm:text-3xl"
            >
              {title}
            </h2>
          </div>
        </div>
        {error && (
          <p
            role={loading ? 'status' : 'alert'}
            className="text-sm text-secondary-wh40k"
          >
            {loading ? 'Trying to reach the status service again.' : error}{' '}
            {historical
              ? 'Showing the last confirmed results until a new report arrives.'
              : 'Current service health is unknown.'}
          </p>
        )}
        {report && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums text-secondary-wh40k">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="size-4 shrink-0" aria-hidden="true" />
              <time dateTime={report.timestamp}>
                {historical
                  ? 'Last confirmed ' + time(report.timestamp) + ' (historical)'
                  : 'Checked ' + time(report.timestamp)}
              </time>
            </span>
            {report.duration !== null && (
              <span>
                Check duration{' '}
                <strong className="text-primary-wh40k">
                  {report.duration} ms
                </strong>
              </span>
            )}
          </div>
        )}
        <div className="flex items-center justify-between gap-2 border-t border-(--card-border) pt-2">
          <p className="text-sm leading-snug text-secondary-wh40k">
            Checks every {intervalSeconds} seconds
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={(event) => {
              if (event.detail === 0) heading.current?.focus()
              refresh()
            }}
            aria-busy={loading}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg) disabled:cursor-wait"
          >
            <RefreshCw
              className={
                'size-4 ' + (loading ? 'motion-safe:animate-spin' : '')
              }
              aria-hidden="true"
            />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </section>
      <Panel
        title="Service checks"
        flush
        meta={historical ? 'Historical — last confirmed report' : undefined}
      >
        <div className="divide-y divide-(--card-border)">
          {services.map(({ key, label, pass, icon }) => (
            <ServiceRow
              key={key}
              name={label}
              pass={pass}
              icon={icon}
              check={report?.[key]}
              historical={historical}
              pending={pending}
            />
          ))}
          {report && report.additionalFailures.length > 0 && (
            <div className="space-y-1 px-(--kit-pad) py-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold">
                <CircleAlert
                  aria-hidden="true"
                  className="size-4 text-(--danger)"
                />
                {historical
                  ? 'Other issues at last check'
                  : 'Other issues reported'}
              </h4>
              <ul className="list-inside list-disc text-sm text-secondary-wh40k">
                {report.additionalFailures.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Panel>
      <ReportHistory reports={reports} />
      <p className="text-sm text-secondary-wh40k">
        If the services are working but your guild data looks out of date, check
        the last sync on the guild API key page.
      </p>
      <div className="flex flex-wrap gap-x-5">
        <Link
          href="/api-keys"
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg text-sm font-semibold text-(--accent) hover:underline"
        >
          Guild API key
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-(--accent) hover:underline"
        >
          Return to Tacticus Analytics
        </Link>
      </div>
    </div>
  )
}
