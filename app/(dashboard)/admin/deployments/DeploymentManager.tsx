'use client'

import { useEffect, useState } from 'react'
import {
  Activity,
  BookOpen,
  Clock3,
  PackageOpen,
  RefreshCw
} from 'lucide-react'
import { Button, Chip, Panel, Stat } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import { DEPLOYMENT_RUNBOOK_GUIDANCE } from '@/app/lib/admin/deployment-guidance'
import { AdminHeader } from '../AdminHeader'

interface Report {
  version: string | null
  build: number | null
  updated: string | null
  checked: string
}

type State =
  | { kind: 'loading' | 'ready' | 'failed'; report: Report | null }
  | { kind: 'unavailable' | 'access'; report: null }

const whenChecked = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'UTC',
  timeZoneName: 'short'
})

function readReport(result: unknown): Report {
  if (
    !result ||
    typeof result !== 'object' ||
    !('selfHosted' in result) ||
    result.selfHosted !== true ||
    !('current' in result) ||
    !('timestamp' in result)
  ) {
    throw new Error('Missing release details')
  }
  const { current, timestamp } = result
  if (
    !current ||
    typeof current !== 'object' ||
    !('version' in current) ||
    typeof current.version !== 'string' ||
    typeof timestamp !== 'string' ||
    !Number.isFinite(Date.parse(timestamp))
  )
    throw new Error('Invalid release details')
  const version = current.version.trim()
  const build = 'buildNumber' in current ? current.buildNumber : null
  const updated = 'lastUpdated' in current ? current.lastUpdated : null
  // A missing version file returns "unknown" with build 0 and a blank date.
  return {
    version: version && version !== 'unknown' ? version : null,
    build:
      typeof build === 'number' && Number.isSafeInteger(build) && build > 0
        ? build
        : null,
    updated:
      typeof updated === 'string' && updated.trim() ? updated.trim() : null,
    checked: timestamp
  }
}

function RecordedVersion({
  report,
  previous
}: {
  report: Report
  previous: boolean
}) {
  return (
    <Panel
      headingLevel={2}
      title="Version details"
      actions={previous ? <Chip tone="warn">Previous result</Chip> : undefined}
      footer={
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-secondary-wh40k">
          <Clock3 aria-hidden="true" className="size-4" />
          <span>Last checked</span>
          <time className="tabular-nums" dateTime={report.checked}>
            {whenChecked.format(new Date(report.checked))}
          </time>
        </p>
      }
    >
      {report.version ? (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <Stat
            label="App version"
            value={<span className="font-mono">{report.version}</span>}
            className="flex-1 basis-40"
            size="lg"
          />
          {report.build !== null && (
            <Stat
              label="Build number"
              className="flex-1 basis-32"
              size="lg"
              value={report.build}
            />
          )}
          {report.updated && (
            <Stat
              className="flex-1 basis-40"
              size="lg"
              label="Version updated"
              value={report.updated}
            />
          )}
        </div>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          No version was recorded for this installation.
        </p>
      )}
    </Panel>
  )
}

export function DeploymentManager() {
  const [state, setState] = useState<State>({ kind: 'loading', report: null })
  const [request, setRequest] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const fail = () =>
      setState((previous) => ({ kind: 'failed', report: previous.report }))
    const timer = window.setTimeout(() => {
      controller.abort()
      fail()
    }, 15000)
    async function load() {
      try {
        const res = await fetch('/api/admin/deployments', {
          method: 'GET',
          cache: 'no-store',
          signal
        })
        if (signal.aborted) return
        if (res.status === 401 || res.status === 403) {
          setState({ kind: 'access', report: null })
          return
        }
        // The route returns validation status only outside self-hosted mode.
        if (res.status === 400) {
          setState({ kind: 'unavailable', report: null })
          return
        }
        if (!res.ok) throw new Error('Check interrupted')
        const report = readReport(await res.json())
        if (!signal.aborted) setState({ kind: 'ready', report })
      } catch {
        if (!signal.aborted) fail()
      } finally {
        window.clearTimeout(timer)
      }
    }
    void load()
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [request])
  const loading = state.kind === 'loading'
  function refresh() {
    if (loading) return
    setState({ kind: 'loading', report: state.report })
    setRequest((n) => n + 1)
  }
  return (
    <div className="mx-auto max-w-4xl space-y-(--kit-gap) text-primary-wh40k">
      <AdminHeader
        title="Release information"
        meta={<Chip>Read only</Chip>}
        actions={
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-2 text-sm"
            onClick={refresh}
            aria-busy={loading}
            aria-disabled={loading}
          >
            <RefreshCw
              aria-hidden="true"
              className={
                'size-4 shrink-0 ' + (loading ? 'motion-safe:animate-spin' : '')
              }
            />
            Refresh
          </Button>
        }
      />
      {loading && (
        <p role="status" className="text-sm text-secondary-wh40k">
          Checking version details…
        </p>
      )}
      {state.kind === 'unavailable' && (
        <Panel headingLevel={2} title="Version report unavailable">
          <p className="flex items-start gap-2 text-sm text-secondary-wh40k">
            <PackageOpen
              aria-hidden="true"
              className="size-5 shrink-0 text-(--accent)"
            />
            Version details are available on self-hosted installations. You can
            check service health below.
          </p>
        </Panel>
      )}
      {state.kind === 'access' && (
        <InlineAlert
          tone="warning"
          role="alert"
          className="text-sm!"
          title="Check your admin access"
        >
          Sign in with an administrator account and refresh to see version
          details.
        </InlineAlert>
      )}
      {state.kind === 'failed' && (
        <InlineAlert
          tone="warning"
          role="alert"
          className="text-sm!"
          title="Could not check the version"
        >
          {state.report
            ? 'Showing the last successful check. Refresh to try again.'
            : 'Refresh to try again or check service status.'}
        </InlineAlert>
      )}
      {state.report && (
        <RecordedVersion
          previous={state.kind === 'failed'}
          report={state.report}
        />
      )}
      <Panel
        headingLevel={2}
        title={
          <span className="flex items-center gap-2">
            <BookOpen aria-hidden="true" className="size-5 text-(--accent)" />
            Releases and rollbacks
          </span>
        }
      >
        <p className="max-w-prose text-sm text-secondary-wh40k">
          {DEPLOYMENT_RUNBOOK_GUIDANCE}
        </p>
        <Link
          prefetch={false}
          href="/status"
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
        >
          <Activity aria-hidden="true" className="size-4 text-(--accent)" />
          Service status
        </Link>
      </Panel>
    </div>
  )
}
