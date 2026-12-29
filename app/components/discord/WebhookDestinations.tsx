'use client'

import { useEffect, useState } from 'react'
import { Button } from '@tacticus/ui-kit'
import type { LucideIcon } from 'lucide-react'
import { WebhookEditor } from './WebhookEditor'

export interface WebhookConfig {
  reminder_minutes?: number | null
  reminder_role_id?: string | null
  id?: string
  webhook_type: string
  webhook_url: string | null
  description: string | null
  thread_id?: string | null
  enabled: boolean
  last_tested?: string | null
}

export interface Destination {
  type: string
  name: string
  description: string
  icon: LucideIcon
  thread?: boolean
  details?: { trigger: string; example: string }
  testMessage?: (name: string) => string
  generatedExample?: string
}

export type WebhookScope = { guild_code: string } | { cluster_id: string }
type RecordsByType = Record<string, WebhookConfig>

export interface DestinationOptions {
  scope: WebhookScope
  canManage: boolean
  active?: boolean
  showLeaderboardRefresh?: boolean
  onDraftChange?: (type: string, dirty: boolean) => void
  onBusyChange?: (type: string, busy: boolean) => void
}

interface Props extends DestinationOptions {
  title: string
  groups: Array<{ name?: string; entries: Destination[] }>
  className?: string
  onStatusChange?: (enabled: boolean | null) => void
}

export function WebhookDestinations(props: Props) {
  const query =
    'guild_code' in props.scope
      ? 'guild_code=' + encodeURIComponent(props.scope.guild_code)
      : 'cluster_id=' + encodeURIComponent(props.scope.cluster_id)
  return <DestinationList key={query} {...props} query={query} />
}

function DestinationList({
  title,
  groups,
  scope,
  query,
  active = true,
  canManage,
  className,
  onStatusChange,
  onDraftChange,
  onBusyChange,
  showLeaderboardRefresh
}: Props & { query: string }) {
  const [saved, setSaved] = useState<RecordsByType | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)

  useEffect(() => {
    let current = true
    async function load() {
      setFailed(false)
      setSaved(null)
      try {
        const response = await fetch('/api/webhooks/save?' + query, {
          cache: 'no-store'
        })
        const data = await response.json()
        if (
          !response.ok ||
          data?.success === false ||
          !Array.isArray(data?.webhooks) ||
          data.webhooks.some(
            (row: WebhookConfig | null) =>
              typeof row?.webhook_type !== 'string' ||
              typeof row.enabled !== 'boolean'
          )
        )
          throw Error()
        const next = Object.fromEntries(
          data.webhooks.map((row: WebhookConfig) => [row.webhook_type, row])
        )
        if (current) setSaved(next)
      } catch {
        if (current) setFailed(true)
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [attempt, query])
  useEffect(() => {
    if (failed) onStatusChange?.(null)
    else if (saved)
      onStatusChange?.(
        Object.values(saved).some((row) => row.enabled && !!row.webhook_url)
      )
  }, [failed, saved, onStatusChange])

  if (failed)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
        <p role="alert" className="text-sm text-primary-wh40k">
          Couldn’t load saved webhooks. No changes were made.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 text-sm"
          onClick={() => retry((n) => n + 1)}
        >
          Try again
        </Button>
      </div>
    )
  if (!saved)
    return (
      <p role="status" className="p-(--kit-pad) text-sm text-secondary-wh40k">
        Loading webhooks…
      </p>
    )
  const cluster = 'cluster_id' in scope
  const visible = groups.flatMap((group) => group.entries)
  const activeCount = (entries: Destination[]) =>
    entries.filter(
      (item) => saved[item.type]?.enabled && saved[item.type]?.webhook_url
    ).length
  return (
    <div className={className}>
      <header className="mb-2">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-primary-wh40k">
          {cluster ? 'Cluster webhooks' : 'Discord webhooks'}
          <span className="text-xs font-medium text-secondary-wh40k">
            {activeCount(visible)} of {visible.length} active
          </span>
        </h2>
        <p className="text-sm text-secondary-wh40k">
          {cluster
            ? 'These destinations serve the whole cluster. For one guild, open its webhooks in Guilds.'
            : 'Each destination saves separately. Preview a test before posting it.'}
        </p>
      </header>
      <div
        className={
          cluster
            ? 'grid items-start gap-4 xl:grid-cols-3'
            : 'space-y-(--kit-gap)'
        }
      >
        {groups.map((group) => (
          <div
            className="min-w-0 space-y-(--kit-gap)"
            key={group.name ?? 'guild'}
          >
            {group.name && (
              <h3 className="flex min-h-7 items-center justify-between gap-2 border-b border-(--card-border) pb-1 text-sm font-semibold text-primary-wh40k">
                {group.name}
                <span className="text-xs font-normal text-secondary-wh40k">
                  {activeCount(group.entries)} of {group.entries.length} on
                </span>
              </h3>
            )}
            {group.entries.map((item) => (
              <WebhookEditor
                key={item.type}
                active={active}
                entry={item}
                saved={saved[item.type]}
                title={title}
                scope={scope}
                canManage={canManage}
                showLeaderboardRefresh={showLeaderboardRefresh}
                onDraftChange={onDraftChange}
                onBusyChange={onBusyChange}
                onSaved={(row) =>
                  setSaved((previous) => ({ ...previous, [item.type]: row }))
                }
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
