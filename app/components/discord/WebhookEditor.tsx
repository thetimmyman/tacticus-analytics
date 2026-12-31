'use client'

import { useEffect, useId, useState, useRef } from 'react'
import {
  leadTimes,
  leadLabel,
  validRole
} from '@/app/lib/season-recap/reminder-options'
import { Input, Switch, Button } from '@tacticus/ui-kit'
import { ChevronDown, RefreshCw, Eye, EyeOff } from 'lucide-react'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { validateDiscordWebhookUrl } from '@/app/lib/webhooks/validate-url'
import { isMaskedDiscordWebhookUrl } from '@/app/lib/webhooks/mask-url'
import type {
  Destination,
  DestinationOptions,
  WebhookConfig
} from './WebhookDestinations'

type Action = 'save' | 'remove' | 'test' | 'refresh'
type Prompt = Exclude<Action, 'save'>

interface EditorProps extends DestinationOptions {
  title: string
  entry: Destination
  saved?: WebhookConfig
  onSaved: (saved: WebhookConfig) => void
}
export function WebhookEditor({
  entry,
  saved,
  active,
  scope,
  title,
  canManage,
  onDraftChange,
  onBusyChange,
  showLeaderboardRefresh,
  onSaved
}: EditorProps) {
  const id = useId()
  const submitting = useRef(false)
  const Heading = 'cluster_id' in scope ? 'h4' : 'h3'
  const [threadDraft, changeThread] = useState<string | null>(null)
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
  const reminder = type === 'season_end'
  const [minutes, setMinutes] = useState<number | null>(null)
  const [role, setRole] = useState<string | null>(null)
  const lead = minutes ?? saved?.reminder_minutes ?? 90
  const mention = role ?? saved?.reminder_role_id ?? ''
  const connected = !!saved?.webhook_url
  const replacing = editing || !connected
  const enabled = delivery ?? saved?.enabled ?? false
  const savedThread = saved?.thread_id ?? ''
  const thread = threadDraft ?? (replacing ? '' : savedThread)
  const validThread =
    !entry.thread || !thread.trim() || /^\d+$/.test(thread.trim())
  const dirty =
    (reminder &&
      (lead !== (saved?.reminder_minutes ?? 90) ||
        mention !== (saved?.reminder_role_id ?? ''))) ||
    !!address.trim() ||
    enabled !== !!saved?.enabled ||
    (!!entry.thread && thread.trim() !== (replacing ? '' : savedThread))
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
    validThread &&
    (!reminder || validRole(mention)) &&
    (validAddress ||
      (!connected && !enabled && !address.trim() && !thread.trim()))
  const tested = saved?.last_tested ? new Date(saved.last_tested) : null
  const testedAt =
    hasMounted && tested && Number.isFinite(tested.getTime())
      ? new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short'
        }).format(tested)
      : null
  const preview = entry.testMessage?.(title)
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
    setMinutes(null)
    setRole(null)
    // Clear the parent's discard guard in the same update as the success message.
    onDraftChange?.(type, false)
    enter('')
    changeThread(null)
    edit(false)
    reveal(false)
    toggle(null)
    resetFeedback()
  }

  async function apply(action: Action) {
    if (locked || submitting.current) return
    if (
      action === 'refresh' &&
      (!showLeaderboardRefresh || !('guild_code' in scope))
    )
      return
    if ((action === 'save' && !canSave) || (action === 'test' && !canTest))
      return
    submitting.current = true
    onBusyChange?.(type, true)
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
            ...scope,
            webhook_type: type,
            enabled: action === 'remove' ? false : enabled,
            ...(reminder
              ? {
                  reminder_minutes: action === 'remove' ? 90 : lead,
                  reminder_role_id: action === 'remove' ? null : mention || null
                }
              : {}),
            thread_id:
              action === 'remove'
                ? null
                : entry.thread
                  ? thread.trim() || null
                  : replacing
                    ? null
                    : savedThread || null,
            ...(action === 'remove'
              ? { webhook_url: null }
              : replacing
                ? { webhook_url: address.trim() || null }
                : {})
          }
        : action === 'test'
          ? {
              webhook_type: type,
              ...(preview ? { custom_message: preview } : {}),
              ...(replacing
                ? { webhook_url: address.trim() }
                : { webhook_id: saved?.id })
            }
          : scope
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
      submitting.current = false
      onBusyChange?.(type, false)
      start(null)
      ask(null)
    }
  }
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg) text-sm text-primary-wh40k">
      <Heading>
        <button
          type="button"
          className="flex min-h-14 w-full scroll-mt-40 items-center gap-2.5 p-(--kit-pad) text-left hover:bg-(--hover-bg) focus-visible:-outline-offset-4"
          aria-expanded={open}
          aria-controls={id + '-destination'}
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
              {reminder && saved?.enabled
                ? 'Send once ' +
                  leadLabel(saved.reminder_minutes ?? 90) +
                  ' before Guild Raids close.'
                : entry.description}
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
      </Heading>
      <div
        id={id + '-destination'}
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
        {reminder && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid content-start gap-1 font-semibold">
              Send before Guild Raids close
              <select
                className="min-h-11 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 font-normal"
                disabled={locked}
                value={lead}
                onChange={(e) => {
                  setMinutes(Number(e.target.value))
                  resetFeedback()
                }}
              >
                {leadTimes.map((value) => (
                  <option key={value} value={value}>
                    {leadLabel(value)}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <label
                className="mb-1 block font-semibold"
                htmlFor={id + '-role'}
              >
                Discord role ID (optional)
              </label>
              <Input
                id={id + '-role'}
                disabled={locked}
                inputMode="numeric"
                value={mention}
                onChange={(e) => {
                  setRole(e.target.value.trim())
                  resetFeedback()
                }}
                aria-invalid={!validRole(mention)}
                aria-describedby={id + '-role-help'}
              />
              <p
                id={id + '-role-help'}
                className="mt-1 text-sm text-secondary-wh40k"
              >
                {validRole(mention)
                  ? 'Leave blank to post without a ping.'
                  : 'Enter a role ID with 17–20 digits.'}
              </p>
            </div>
          </div>
        )}
        {replacing ? (
          <div>
            <label
              className="mb-1 block font-semibold"
              htmlFor={id + '-webhook'}
            >
              {name} webhook URL
            </label>
            <div className="relative">
              <Input
                id={id + '-webhook'}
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
                aria-describedby={id + '-webhook-hint'}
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
              id={id + '-webhook-hint'}
              className="mt-1.5 text-xs text-secondary-wh40k"
            >
              {address && !validAddress
                ? validation?.ok === false && validation.kind === 'channel-url'
                  ? 'That’s a channel link. Copy the webhook URL from Discord integrations.'
                  : 'Enter the complete webhook URL from Discord integrations.'
                : connected
                  ? saved?.thread_id
                    ? 'Replacing the address clears the previous thread.'
                    : 'The original address stays saved until you apply changes.'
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
                  changeThread(null)
                  edit(true)
                  resetFeedback()
                  requestAnimationFrame(() =>
                    document.getElementById(id + '-webhook')?.focus()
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
        {entry.thread && (
          <div>
            <label
              className="mb-1 block font-semibold"
              htmlFor={id + '-thread'}
            >
              Forum thread ID
            </label>
            <Input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              id={id + '-thread'}
              aria-label={name + ' forum thread ID'}
              aria-describedby={id + '-thread-hint'}
              aria-invalid={!validThread}
              placeholder="Optional"
              className="min-h-11 text-sm"
              disabled={locked}
              value={thread}
              onChange={(event) => {
                changeThread(event.target.value)
                resetFeedback()
              }}
            />
            <p
              className="mt-1.5 text-xs text-secondary-wh40k"
              id={id + '-thread-hint'}
            >
              {validThread
                ? 'For automated posts only. Leave blank for the default channel.'
                : 'Enter the thread ID using digits only.'}
            </p>
          </div>
        )}
        {entry.details && (
          <details className="rounded-lg border border-(--card-border) px-2.5">
            <summary className="cursor-pointer py-3 font-medium">
              When it posts and an example
            </summary>
            <p className="text-xs text-secondary-wh40k">
              {entry.details.trigger}
            </p>
            <p className="my-2 rounded-md bg-(--hover-bg) p-2 text-sm whitespace-pre-line wrap-anywhere">
              {entry.details.example}
            </p>
          </details>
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
        {showLeaderboardRefresh &&
          type === 'leaderboard' &&
          saved?.enabled &&
          connected && (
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
                {preview ?? entry.generatedExample}
              </span>
              {(thread.trim() || savedThread) && (
                <span className="block text-sm">
                  This test goes directly to the webhook URL. It skips the
                  separate thread ID.
                </span>
              )}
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
