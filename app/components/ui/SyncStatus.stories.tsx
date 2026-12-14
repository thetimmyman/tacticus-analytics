import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useState } from 'react'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { ToastProvider } from '@/app/providers/ToastProvider'
import {
  CornerDockProvider,
  HostedStatusScope
} from '@/app/providers/CornerDockContext'
import MonitorTelemetryStrip from '@/app/(dashboard)/_components/MonitorTelemetryStrip'
import { SyncStatusPanel } from './SyncStatusPanel'

const meta: Meta = {
  title: 'UI/Sync status',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/home', query: { season: '112' } } }
  },
  beforeEach: ({ id }) => {
    const scene = id.split('--')[1]
    if (scene === 'season-retry') performance.clearMarks('season-example:read')
    const original = window.fetch
    let recovered = false
    let confirmed = false
    let reads = 0
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      const path = url.pathname
      if (path === '/api/health/telemetry') {
        return Response.json({
          api_calls_24h: 220,
          errors_24h: 0,
          last_poll_at: '2026-10-16T13:28:06Z'
        })
      }
      if (path === '/api/health/status') {
        performance.mark('status-example:health')
        if (scene === 'unavailable' && !recovered)
          return Response.json(
            { state: 'red', summary: 'Status check failed' },
            { status: 503 }
          )
        if (scene === 'stopped')
          return Response.json({
            state: 'red',
            summary: 'No successful sync recorded'
          })
        if (scene === 'late')
          return Response.json({
            state: 'yellow',
            summary: 'Last sync 15m ago · 9 webhook errors in 24h'
          })
        return Response.json({ state: 'green', summary: 'Last sync 2m ago' })
      }
      if (path === '/api/sync/freshness') {
        performance.mark('status-example:freshness')
        reads++
        if (scene === 'unavailable' && !recovered)
          return Response.json({}, { status: 503 })
        if (scene === 'lost-reading' && reads > 1)
          return Response.json({}, { status: 503 })
        const ageSeconds = confirmed
          ? 3
          : scene === 'stopped'
            ? 430000
            : scene === 'first-check'
              ? null
              : scene === 'late'
                ? 7900
                : 300
        return Response.json({
          guildCode: 'EXAMPLE',
          feeds: [{ key: 'raid', cadenceSeconds: 3600, ageSeconds }]
        })
      }
      if (path === '/api/guild/trigger-sync') {
        performance.mark('status-example:sync')
        if (
          init?.method !== 'POST' ||
          JSON.parse(String(init.body)).guild_code !== 'EXAMPLE'
        )
          return Response.json({}, { status: 400 })
        if (scene === 'busy')
          return Response.json(
            { success: true, skipped: 'sync_in_progress' },
            { status: 202 }
          )
        if (scene === 'cooldown')
          return Response.json(
            { error: { metadata: { retryAfter: 53 } } },
            { status: 429 }
          )
        if (scene === 'partial')
          return Response.json(
            { error: { metadata: { partial: true } } },
            { status: 502 }
          )
        if (scene === 'interrupted') throw Error('Example network interruption')
        if (scene === 'pending')
          await new Promise((resolve) => window.setTimeout(resolve, 1800))
        confirmed = true
        return Response.json({ success: true, battles_synced: 14 })
      }
      return original(input, init)
    }
    const recover = () => {
      recovered = true
    }
    window.addEventListener('sync-example:recover', recover)
    return () => {
      window.fetch = original
      window.removeEventListener('sync-example:recover', recover)
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>
function StatusExample({ hosted = true }: { hosted?: boolean }) {
  const [selected, setSelected] = useState<number | null>(null)
  return (
    <ToastProvider>
      <RadixTooltipProvider>
        <CornerDockProvider>
          <ExampleShell
            role="member"
            afterMain={hosted ? <MonitorTelemetryStrip /> : null}
          >
            <h1 className="mb-3 text-xl font-semibold text-primary-wh40k">
              Guild updates
            </h1>
            <div className="divide-y divide-(--card-border) rounded-xl border border-(--card-border) bg-(--card-bg)">
              {Array.from({ length: 16 }, (_, index) => (
                <div
                  key={index}
                  className="flex min-h-14 items-center justify-between gap-2 px-3 text-sm text-primary-wh40k"
                >
                  <span>{'Raid report ' + (index + 1)}</span>
                  <button
                    type="button"
                    aria-pressed={selected === index}
                    onClick={() => setSelected(index)}
                    className="min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-(--hover-bg)"
                  >
                    {selected === index ? 'Selected' : 'Select'}
                  </button>
                </div>
              ))}
            </div>
          </ExampleShell>
          {hosted && <HostedStatusScope />}
          <SyncStatusPanel />
        </CornerDockProvider>
      </RadixTooltipProvider>
    </ToastProvider>
  )
}
const example = () => <StatusExample />
export const Current: Story = { render: example }
export const FirstCheck: Story = { render: example }
export const Late: Story = { render: example }
export const Stopped: Story = { render: example }
export const Unavailable: Story = { render: example }
export const LostReading: Story = { render: example }
export const Pending: Story = { render: example }
export const Busy: Story = { render: example }
export const Cooldown: Story = { render: example }
export const Partial: Story = { render: example }
export const Interrupted: Story = { render: example }
export const SignedInPublicPage: Story = {
  render: () => <StatusExample hosted={false} />
}

export const SeasonRetry: Story = { render: example }
export const SeasonLoading: Story = { render: example }
export const EarlySeason: Story = {
  render: example,
  parameters: {
    nextjs: { navigation: { pathname: '/home', query: { season: '7' } } }
  }
}
export const LongSeason: Story = {
  render: example,
  parameters: {
    nextjs: { navigation: { pathname: '/home', query: { season: '1000' } } }
  }
}
