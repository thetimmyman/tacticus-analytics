'use client'

import { useEffect, useState } from 'react'
import { Input, Switch, Button } from '@tacticus/ui-kit'
import {
  Activity,
  Bell,
  MessageSquare,
  Shield,
  Swords,
  TestTube,
  ChevronDown,
  RefreshCw,
  Eye,
  EyeOff
} from 'lucide-react'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { validateDiscordWebhookUrl } from '@/app/lib/webhooks/validate-url'
import { isMaskedDiscordWebhookUrl } from '@/app/lib/webhooks/mask-url'
import { PROACTIVE_TOKEN_MANAGEMENT_WEBHOOK_TYPE } from '@/app/lib/discord/proactive-token-management'

interface WebhookConfig {
  id?: string
  webhook_type: string
  webhook_url: string | null
  description: string | null
  thread_id?: string | null
  enabled: boolean
  last_tested?: string | null
}

interface WebhookSettingsProps {
  guildCode: string
  guildName: string
  canManage: boolean
  showProactiveTokenManagement?: boolean
  className?: string
  active?: boolean
  onStatusChange?: (enabled: boolean | null) => void
  onDraftChange?: (type: string, dirty: boolean) => void
}

const WEBHOOK_TYPES: Array<{
  type: string
  name: string
  description: string
  icon: typeof MessageSquare
  testMessage: (guildName: string) => string
}> = [
  {
    type: 'leaderboard',
    name: 'Leaderboard',
    description: 'Post leaderboard updates to Discord.',
    icon: MessageSquare,
    testMessage: (guildName) =>
      `[Test] ${guildName} leaderboard webhook is connected. Automated updates will appear here.`
  },
  {
    type: 'gr_availability',
    name: 'Raid availability',
    description: 'Share token availability and player status.',
    icon: Activity,
    testMessage: (guildName) =>
      `[Test] ${guildName} token availability webhook is connected. Token summaries will display in this channel.`
  },
  {
    type: PROACTIVE_TOKEN_MANAGEMENT_WEBHOOK_TYPE,
    name: 'Proactive token alerts · Alpha',
    description: 'Warn players approaching the token cap.',
    icon: Bell,
    testMessage: (guildName) =>
      `[Test] ${guildName} proactive token webhook is connected. Alpha reminders will trigger for capped and near-cap players.`
  },
  {
    type: 'boss_assignments',
    name: 'Boss assignments',
    description: 'Share the next season’s assignments.',
    icon: Shield,
    testMessage: (guildName) =>
      `[Test] ${guildName} boss assignment webhook is connected. Assignment tables will appear here when published.`
  },
  {
    type: 'diagnostic_messages',
    name: 'Diagnostic messages',
    description: 'Receive diagnostics when enabled.',
    icon: TestTube,
    testMessage: (guildName) =>
      `[Test] ${guildName} diagnostic webhook is connected. Automated diagnostic test messages will post here when enabled.`
  },
  {
    type: 'herald',
    name: 'Herald',
    description: 'Announce boss defeats and availability.',
    icon: Swords,
    testMessage: (guildName) =>
      `[Test] ${guildName} Herald webhook is connected. Defeat and availability notifications will post here after each guild raid sync.`
  }
]

type Destination = (typeof WEBHOOK_TYPES)[number]
type RecordsByType = Record<string, WebhookConfig>
type Action = 'save' | 'remove' | 'test' | 'refresh'
type Prompt = Exclude<Action, 'save'>

export function WebhookSettings({
  guildCode,
  guildName,
  canManage,
  active = true,
  showProactiveTokenManagement = false,
  className,
  onStatusChange,
  onDraftChange
}: WebhookSettingsProps) {
  const [saved, setSaved] = useState<RecordsByType | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)

  useEffect(() => {
    let current = true
    async function load() {
      setFailed(false)
      setSaved(null)
      try {
        const response = await fetch(
          '/api/webhooks/save?guild_code=' + encodeURIComponent(guildCode),
          { cache: 'no-store' }
        )
        const data = await response.json()
        if (
          !response.ok ||
          data?.success === false ||
          !Array.isArray(data?.webhooks)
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
  }, [attempt, guildCode])
  useEffect(() => {
    if (failed) onStatusChange?.(null)
    else if (saved)
      onStatusChange?.(Object.values(saved).some((row) => row.enabled))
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
  const visible = WEBHOOK_TYPES.filter(
    (item) =>
      item.type !== PROACTIVE_TOKEN_MANAGEMENT_WEBHOOK_TYPE ||
      showProactiveTokenManagement
  )
  const enabled = visible.filter(
    (item) => saved[item.type]?.enabled && saved[item.type]?.webhook_url
  ).length
  return (
    <div className={className}>
      <header className="mb-2">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-primary-wh40k">
          Discord webhooks{' '}
          <span className="text-xs font-medium text-secondary-wh40k">
            {enabled} of {visible.length} active
          </span>
        </h2>
        <p className="text-sm text-secondary-wh40k">
          Each destination saves separately. Preview a test before posting it.
        </p>
      </header>
      <div className="space-y-(--kit-gap)">
        {visible.map((item) => (
          <WebhookEditor
            key={item.type}
            active={active}
            entry={item}
            saved={saved[item.type]}
            guildName={guildName}
            guildCode={guildCode}
            canManage={canManage}
            onDraftChange={onDraftChange}
            onSaved={(row) =>
              setSaved((previous) => ({ ...previous, [item.type]: row }))
            }
          />
        ))}
      </div>
    </div>
  )
}

interface EditorProps extends Pick<
  WebhookSettingsProps,
  'guildCode' | 'guildName' | 'canManage' | 'onDraftChange' | 'active'
> {
  entry: Destination
  saved?: WebhookConfig
  onSaved: (saved: WebhookConfig) => void
}
function WebhookEditor({
  entry,
  saved,
  active,
  guildCode,
  guildName,
  canManage,
  onDraftChange,
  onSaved
}: EditorProps) {
  const hasMounted = useHasMounted()
  const [open, setOpen] = useState(false)
  const [editing, edit] = useState(false)
  const [visible, reveal] = useState(false)
  const [address, enter] = useState('')
  const [delivery, toggle] = useState<boolean | null>(null)
  const [busy, start] = useState<Action | null>(null)
  const [prompt, ask] = useState<Prompt | null>(null)
  const [message, report] = useState('')
  const [error, fail] = useState('')
  const { type, name, icon: Icon } = entry
  const connected = !!saved?.webhook_url
  const replacing = editing || !connected
  const enabled = delivery ?? saved?.enabled ?? false
  const dirty = !!address.trim() || enabled !== !!saved?.enabled
  const locked = !!busy || !canManage
  const validation = address.trim() ? validateDiscordWebhookUrl(address) : null
  const validAddress = replacing
    ? validation?.ok === true && !isMaskedDiscordWebhookUrl(address)
    : connected
  const diagnostic = type === 'diagnostic_messages'
  const needsSave = diagnostic && (!saved?.enabled || !saved.id || replacing)
  const canTest =
    !locked && validAddress && !needsSave && (replacing || !!saved?.id)
  const canSave =
    !locked &&
    dirty &&
    (validAddress || (!connected && !enabled && !address.trim()))
  const tested = saved?.last_tested ? new Date(saved.last_tested) : null
  const testedAt =
    hasMounted && tested && Number.isFinite(tested.getTime())
      ? new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short'
        }).format(tested)
      : null
  const preview = entry.testMessage(guildName)
  useEffect(() => {
    if (!active) reveal(false)
  }, [active])
  useEffect(() => {
    onDraftChange?.(type, dirty)
  }, [dirty, type, onDraftChange])

  function resetFeedback() {
    report('')
    fail('')
  }
  function discard() {
    enter('')
    edit(false)
    reveal(false)
    toggle(null)
    resetFeedback()
  }

  async function apply(action: Action) {
    if (locked) return
    if ((action === 'save' && !canSave) || (action === 'test' && !canTest))
      return
    start(action)
    resetFeedback()
    try {
      const writes = action === 'save' || action === 'remove'
      const url = writes
        ? '/api/webhooks/save'
        : action === 'test'
          ? '/api/webhooks/test'
          : '/api/discord/leaderboard-refresh'
      const body = writes
        ? {
            guild_code: guildCode,
            webhook_type: type,
            enabled: action === 'remove' ? false : enabled,
            thread_id:
              action === 'remove' || replacing
                ? null
                : (saved?.thread_id ?? null),
            ...(action === 'remove'
              ? { webhook_url: null }
              : replacing
                ? { webhook_url: address.trim() || null }
                : {})
          }
        : action === 'test'
          ? {
              webhook_type: type,
              custom_message: preview,
              ...(replacing
                ? { webhook_url: address.trim() }
                : { webhook_id: saved?.id })
            }
          : { guild_code: guildCode }
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const result = await response.json()
      if (!response.ok || result?.success !== true) throw Error()
      if (writes) {
        if (
          result.webhook?.webhook_type !== type ||
          typeof result.webhook.enabled !== 'boolean'
        )
          throw Error()
        onSaved(result.webhook)
        discard()
        report(
          action === 'remove'
            ? 'Address removed. Delivery is off.'
            : 'Changes saved.'
        )
      } else if (action === 'test') {
        report('Test message sent.')
        if (saved && !replacing)
          onSaved({ ...saved, last_tested: new Date().toISOString() })
      } else report('Leaderboard refresh requested.')
    } catch {
      fail(
        action === 'test'
          ? 'Couldn’t confirm the test. Check Discord before sending again.'
          : action === 'refresh'
            ? 'Couldn’t confirm the refresh. Check your leaderboard before trying again.'
            : 'Couldn’t save. Check the address and try again.'
      )
    } finally {
      start(null)
      ask(null)
    }
  }
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg) text-sm text-primary-wh40k">
      <h3>
        <button
          type="button"
          className="flex min-h-14 w-full scroll-mt-40 items-center gap-2.5 p-(--kit-pad) text-left hover:bg-(--hover-bg) focus-visible:-outline-offset-4"
          aria-expanded={open}
          aria-controls={'destination-' + type}
          onClick={() => {
            setOpen(!open)
            reveal(false)
          }}
        >
          <Icon
            aria-hidden="true"
            className="size-5 shrink-0 text-secondary-wh40k"
          />
          <span className="min-w-0 flex-1 wrap-anywhere">
            <span className="block font-semibold">{name}</span>
            <span className="block text-xs font-normal text-secondary-wh40k">
              {entry.description}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1 text-xs">
            <span className="flex items-center gap-1.5 font-medium">
              <span
                aria-hidden="true"
                className={
                  'size-2 rounded-full ' +
                  (connected && saved?.enabled
                    ? 'bg-(--success)'
                    : 'bg-(--card-border)')
                }
              />
              {connected
                ? saved?.enabled
                  ? 'On'
                  : 'Off'
                : saved?.enabled
                  ? 'Needs URL'
                  : 'Not set'}
            </span>
            {dirty && <span className="font-semibold">Unsaved</span>}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={'size-4 shrink-0 ' + (open ? 'rotate-180' : '')}
          />
        </button>
      </h3>
      <div
        id={'destination-' + type}
        hidden={!open}
        className="space-y-3 border-t border-(--card-border) p-(--kit-pad)"
      >
        <div className="flex min-h-11 items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold">Delivery</p>
            <p className="text-xs text-secondary-wh40k">
              {enabled ? 'On' : 'Off'} ·{' '}
              {dirty
                ? 'Save to apply changes.'
                : testedAt
                  ? 'Last tested ' + testedAt
                  : 'No recorded tests.'}
            </p>
          </div>
          <Switch
            aria-label={name + ' delivery'}
            checked={enabled}
            onCheckedChange={(v) => {
              toggle(v)
              resetFeedback()
            }}
            disabled={locked}
            className="shrink-0 before:absolute before:-inset-y-2.5 before:inset-x-0"
          />
        </div>
        {replacing ? (
          <div>
            <label
              className="mb-1 block font-semibold"
              htmlFor={'webhook-' + type}
            >
              {name} webhook URL
            </label>
            <div className="relative">
              <Input
                id={'webhook-' + type}
                type={visible ? 'text' : 'password'}
                value={address}
                onChange={(event) => {
                  enter(event.target.value)
                  resetFeedback()
                }}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                data-1p-ignore
                data-lpignore="true"
                data-bwignore="true"
                placeholder="Paste your webhook URL"
                disabled={locked}
                aria-invalid={!!address && !validAddress}
                aria-describedby={'webhook-hint-' + type}
                className="min-h-11 pr-12 text-sm"
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-md hover:bg-(--hover-bg)"
                disabled={!address || locked}
                aria-label={(visible ? 'Hide ' : 'Show ') + name + ' URL'}
                onClick={() => reveal(!visible)}
              >
                {visible ? (
                  <EyeOff aria-hidden="true" className="size-4" />
                ) : (
                  <Eye aria-hidden="true" className="size-4" />
                )}
              </button>
            </div>
            <p
              id={'webhook-hint-' + type}
              className="mt-1.5 text-xs text-secondary-wh40k"
            >
              {address && !validAddress
                ? validation?.ok === false && validation.kind === 'channel-url'
                  ? 'That’s a channel link. Copy the webhook URL from Discord integrations.'
                  : 'Enter the complete webhook URL from Discord integrations.'
                : connected
                  ? saved?.thread_id
                    ? 'Saving a replacement clears the previous thread.'
                    : 'The saved address stays active until you save.'
                  : 'Copy the URL from the channel’s webhook settings.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-(--hover-bg) p-2.5">
            <span className="text-sm font-medium">
              Address saved{saved?.thread_id ? ' · Thread set' : ''}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="outline"
                type="button"
                size="sm"
                className="min-h-11"
                disabled={locked}
                onClick={() => {
                  edit(true)
                  resetFeedback()
                  requestAnimationFrame(() =>
                    document.getElementById('webhook-' + type)?.focus()
                  )
                }}
              >
                Replace address
              </Button>
              <Button
                variant="danger"
                type="button"
                size="sm"
                className="min-h-11"
                disabled={locked || dirty}
                onClick={() => ask('remove')}
              >
                Remove address
              </Button>
            </div>
          </div>
        )}
        {needsSave && (
          <p className="text-xs text-secondary-wh40k">
            Save and enable this diagnostic destination before sending a test.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            disabled={!canTest}
            onClick={() => ask('test')}
          >
            Send test
          </Button>
          <div className="flex flex-wrap gap-1">
            {(dirty || editing) && (
              <Button
                variant="ghost"
                type="button"
                className="min-h-11"
                size="sm"
                disabled={locked}
                onClick={discard}
              >
                Discard
              </Button>
            )}
            <Button
              type="button"
              className="min-h-11"
              size="sm"
              disabled={!canSave}
              onClick={() => apply('save')}
            >
              {busy === 'save' ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
        {type === 'leaderboard' && saved?.enabled && connected && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-3">
            <p className="flex-1 basis-40 text-xs text-secondary-wh40k">
              Send the latest standings to the saved channel now.
            </p>
            <Button
              type="button"
              size="sm"
              className="min-h-11 gap-1.5"
              variant="outline"
              disabled={locked || dirty || editing}
              onClick={() => ask('refresh')}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Refresh now
            </Button>
          </div>
        )}
        <p role="status" className="text-sm font-semibold empty:hidden">
          {message}
        </p>
        {error && (
          <p role="alert" className="border-l-2 border-(--danger) pl-2">
            {error}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={!!prompt}
        tone={prompt === 'remove' ? 'danger' : 'default'}
        title={
          prompt === 'remove'
            ? 'Remove this address?'
            : prompt === 'refresh'
              ? 'Refresh the Discord leaderboard?'
              : 'Send a test message?'
        }
        description={
          prompt === 'test' ? (
            <span className="block space-y-2">
              <span className="block">
                {replacing
                  ? 'This posts to the new address without saving it.'
                  : 'This posts to the saved channel for ' + name + '.'}
              </span>
              <span className="block rounded-lg border border-(--card-border) p-3 text-sm wrap-anywhere text-primary-wh40k">
                {preview}
              </span>
            </span>
          ) : prompt === 'refresh' ? (
            'This requests a leaderboard update in the saved Discord channel.'
          ) : (
            name +
            ' will stop posting. You’ll need the original URL to reconnect.'
          )
        }
        confirmLabel={
          prompt === 'remove'
            ? 'Remove address'
            : prompt === 'refresh'
              ? 'Refresh now'
              : 'Send test'
        }
        busy={!!busy}
        onCancel={() => ask(null)}
        onConfirm={() => {
          if (prompt) void apply(prompt)
        }}
      />
    </section>
  )
}
