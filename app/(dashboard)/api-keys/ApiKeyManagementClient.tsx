'use client'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Trash2
} from 'lucide-react'
import { Button, PageHeader, Panel } from '@tacticus/ui-kit'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { TACTICUS_API } from '@tacticus/app-core/app-config'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { ConnectionSummary } from './ConnectionSummary'
import {
  updateConnection,
  type GuildConfig,
  type RequestKind,
  type ConnectionResult
} from './connection'

export function GuildConnectionUnavailable() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Guild API key" />
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="text-sm text-primary-wh40k">
            Couldn’t load this guild’s connection. Check the current status
            before making a change.
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-2"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="size-4" aria-hidden />
            Try again
          </Button>
        </div>
      </Panel>
    </div>
  )
}

export default function ApiKeyManagementClient({
  initialConfig,
  canRemove,
  refreshing = false,
  refreshAction
}: {
  initialConfig: GuildConfig
  canRemove: boolean
  refreshing?: boolean
  refreshAction?: () => void
}) {
  // Show the acknowledged write immediately, then defer to the server when a
  // new reading arrives. A background refresh never discards field contents.
  const [saved, setSaved] = useState<{
    before: GuildConfig
    after: GuildConfig
  } | null>(null)
  const config = saved?.before === initialConfig ? saved.after : initialConfig
  const [revealed, reveal] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState<RequestKind | null>(null)
  const lock = useRef(false)
  const [result, setResult] = useState<ConnectionResult | null>(null)
  const [confirming, setConfirming] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const focusAfterClear = useRef(false)
  const feedback = useRef<HTMLDivElement>(null)
  const guild = formatGuildDisplayLabel(
    { display_name: config.display_name, guild_code: config.guild_code },
    config.guild_code
  )
  const pending = busy !== null || refreshing
  const disabled = pending || !value.trim()

  useEffect(() => {
    function hide() {
      reveal(false)
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('blur', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('blur', hide)
    }
  }, [])
  useEffect(() => {
    if (result) feedback.current?.focus()
  }, [result])

  // Wait for the input to be empty and the old alert to leave the DOM.
  // Focusing in the click handler races the previous result's focus effect.
  useLayoutEffect(() => {
    if (!focusAfterClear.current || value || result) return
    focusAfterClear.current = false
    field.current?.focus()
  }, [value, result])

  function change(next: string) {
    if (lock.current) return
    setValue(next)
    setResult(null)
    if (!next) reveal(false)
  }

  async function submit(action: RequestKind) {
    if (
      lock.current ||
      refreshing ||
      (action === 'remove'
        ? !canRemove || !confirming || !config.has_api_key
        : disabled)
    )
      return
    lock.current = true
    setBusy(action)
    reveal(false)
    setResult(null)
    try {
      const next = await updateConnection(config, action, value)
      if (next.ok) {
        setValue('')
        setSaved({ before: initialConfig, after: next.config })
        refreshAction?.()
      }
      setResult(next)
    } finally {
      if (action === 'remove') setConfirming(false)
      lock.current = false
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-(--kit-gap)">
      <PageHeader
        kicker={<span className="wrap-anywhere">{guild}</span>}
        meta={
          config.enabled === false ? (
            <span className="text-sm font-semibold text-(--danger)">
              Inactive guild
            </span>
          ) : null
        }
        title="Guild API key"
        description="This connection supplies raid and roster updates for the whole guild."
      />
      <ConnectionSummary
        config={config}
        actions={
          refreshAction && (
            <Button
              variant="outline"
              type="button"
              className="min-h-11 min-w-11 shrink-0 gap-2 p-0 text-sm"
              title={
                value ? 'Clear the field to refresh status' : 'Refresh status'
              }
              aria-disabled={pending || !!value}
              aria-busy={refreshing}
              onClick={() => {
                if (!pending && !value) {
                  setResult(null)
                  refreshAction()
                }
              }}
            >
              <RefreshCw
                aria-hidden
                className={
                  'size-4 ' + (refreshing ? 'motion-safe:animate-spin' : '')
                }
              />
              <span className="sr-only">
                {refreshing ? 'Refreshing…' : 'Refresh status'}
              </span>
            </Button>
          )
        }
      />
      {result && (
        <div
          ref={feedback}
          role={result.ok ? 'status' : 'alert'}
          tabIndex={-1}
          className="flex min-w-0 scroll-mt-20 items-start gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) p-3 text-sm font-medium text-primary-wh40k focus:outline-2 focus:outline-(--accent)"
        >
          {result.ok ? (
            <Check className="size-5 shrink-0 text-(--success)" aria-hidden />
          ) : (
            <CircleAlert
              className="size-5 shrink-0 text-(--danger)"
              aria-hidden
            />
          )}
          <p>{result.message}</p>
        </div>
      )}
      <Panel aria-label="Update guild connection">
        <div className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-6">
          <div className="min-w-0 space-y-2">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2">
              <label
                htmlFor="guild-connection-value"
                className="inline-flex items-center gap-1.5 font-semibold text-primary-wh40k"
              >
                <KeyRound aria-hidden className="size-4 text-(--accent)" />
                Guild API Key
              </label>
              {value && (
                <button
                  type="button"
                  className="min-h-11 rounded-md px-2 text-sm font-semibold text-primary-wh40k underline underline-offset-4 disabled:opacity-50"
                  disabled={pending}
                  onClick={() => {
                    focusAfterClear.current = true
                    change('')
                  }}
                >
                  Clear field
                </button>
              )}
            </div>
            <div
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  reveal(false)
              }}
              className="relative"
            >
              <input
                id="guild-connection-value"
                ref={field}
                type={revealed ? 'text' : 'password'}
                value={value}
                onChange={(e) => change(e.target.value)}
                disabled={pending}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-describedby="key-privacy"
                placeholder="Paste a guild key"
                className="min-h-12 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pr-14! pl-3 text-base text-(--input-text)"
              />
              <button
                type="button"
                aria-label={revealed ? 'Hide key' : 'Show key'}
                aria-controls="guild-connection-value"
                className="absolute top-1/2 right-0.5 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-60"
                disabled={!value || pending}
                onPointerDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  // Keep the field active on touch screens. When opened from
                  // elsewhere, give the control a blur target of its own.
                  if (
                    !event.currentTarget.parentElement?.contains(
                      document.activeElement
                    )
                  )
                    event.currentTarget.focus({ preventScroll: true })
                  reveal((open) => !open)
                }}
              >
                {revealed ? (
                  <EyeOff aria-hidden className="size-5" />
                ) : (
                  <Eye aria-hidden className="size-5" />
                )}
              </button>
            </div>
            <p
              id="key-privacy"
              className="flex items-start gap-1.5 text-sm text-secondary-wh40k"
            >
              <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                The saved key stays hidden. Keep your key private and replace it
                if it has been shared.
              </span>
            </p>
            <a
              href={TACTICUS_API.ORIGIN + '/'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary-wh40k underline underline-offset-4"
            >
              Get a key from Tacticus{' '}
              <ArrowUpRight className="size-4" aria-hidden />
              <span className="sr-only">Opens in a new tab</span>
            </a>
          </div>
          <div className="min-w-0 space-y-3 border-t border-(--card-border) pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <h2 className="text-base font-semibold text-primary-wh40k">
              Choose how to update
            </h2>
            <div className="space-y-1.5">
              <Button
                type="button"
                disabled={disabled}
                onClick={() => void submit('save')}
                className="min-h-11 w-full gap-2"
                aria-describedby="guild-save-description"
              >
                <RefreshCw aria-hidden className="size-4" />
                {busy === 'save' ? 'Saving…' : 'Save API Key'}
              </Button>
              <p
                id="guild-save-description"
                className="text-sm text-secondary-wh40k"
              >
                Verify and save the key, then request a guild sync now.
              </p>
            </div>
            <div className="space-y-1.5">
              <Button
                type="button"
                variant="outline"
                data-testid="replace-verify-button"
                disabled={disabled}
                onClick={() => void submit('replace')}
                className="min-h-11 w-full gap-2"
                aria-describedby="guild-replace-description"
              >
                <ShieldCheck aria-hidden className="size-4" />
                {busy === 'replace' ? 'Verifying…' : 'Replace + Verify'}
              </Button>
              <p
                id="guild-replace-description"
                className="text-sm text-secondary-wh40k"
              >
                Verify and save the key. Leave the next sync to the usual
                schedule.
              </p>
            </div>
          </div>
        </div>
      </Panel>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <details className="group min-w-0 flex-1 basis-56">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)">
            Getting your guild key
            <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
          </summary>
          <ol className="max-w-prose list-decimal space-y-1 pl-7 text-sm text-secondary-wh40k">
            <li>
              Open the Tacticus link above and sign in with your game account.
            </li>
            <li>Generate or copy a Guild &amp; Guild Raid key for {guild}.</li>
            <li>
              Paste it here and choose whether to request a sync immediately.
            </li>
          </ol>
        </details>
        {canRemove && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              reveal(false)
              setConfirming(true)
            }}
            disabled={pending || !config.has_api_key}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-medium text-(--danger) hover:inset-ring-2 disabled:opacity-60"
          >
            <Trash2 aria-hidden className="size-4" />
            Remove API Key
          </button>
        )}
      </div>
      {canRemove && (
        <ConfirmDialog
          open={confirming}
          tone="danger"
          title="Remove the guild API key?"
          description={
            'Automatic roster and raid updates for ' +
            guild +
            ' will stop until a new key is saved.'
          }
          confirmLabel="Remove key"
          busyLabel="Removing…"
          busy={busy === 'remove'}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void submit('remove')}
        />
      )}
    </div>
  )
}
