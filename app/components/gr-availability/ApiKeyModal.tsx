'use client'

import { useId, useRef, useState } from 'react'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogTitle,
  RadixDialogTrigger,
  RadixDialogDescription
} from '@tacticus/ui-kit'
import { ExternalLink, KeyRound } from 'lucide-react'
import { TACTICUS_SITE } from './types'
import type { usePlayerApiKeyManagement } from './usePlayerApiKeyManagement'
import { StatusMessageIcon } from './StatusMessageIcon'

const secondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-medium hover:bg-(--hover-bg) disabled:opacity-60'
const danger = secondary + ' border-red-500/70 hover:bg-red-500/10'

export function ApiKeyModal({
  connection
}: {
  connection: ReturnType<typeof usePlayerApiKeyManagement>
}) {
  const {
    apiKey,
    setApiKey,
    hasApiKey,
    apiKeyValid,
    savingKey,
    deletingKey,
    saveStatus,
    saveApiKey,
    deleteApiKey,
    lastSuccessfulSync
  } = connection
  const [open, setOpen] = useState(false)
  const [removing, confirmRemoval] = useState(false)
  const keep = useRef<HTMLButtonElement>(null)
  const remove = useRef<HTMLButtonElement>(null)
  const field = useId()
  const busy = savingKey || deletingKey
  function close() {
    if (busy) return
    setOpen(false)
    confirmRemoval(false)
    setApiKey('')
  }
  function ask(value: boolean) {
    confirmRemoval(value)
    requestAnimationFrame(() => {
      ;(value ? keep : remove).current?.focus()
    })
  }
  return (
    <RadixDialog
      open={open}
      onOpenChange={(value) => (value ? setOpen(true) : close())}
    >
      <RadixDialogTrigger asChild>
        <button type="button" className={secondary}>
          <KeyRound size={16} aria-hidden />
          {hasApiKey ? 'Manage API key' : 'Add API key'}
        </button>
      </RadixDialogTrigger>
      <RadixDialogContent
        className="max-w-md gap-3"
        onEscapeKeyDown={(e) => {
          if (removing) {
            e.preventDefault()
            if (!busy) ask(false)
          }
        }}
      >
        <RadixDialogTitle className="pr-10">
          {removing ? 'Remove saved key?' : 'Tacticus connection'}
        </RadixDialogTitle>
        <RadixDialogDescription className="text-sm leading-relaxed text-secondary-wh40k">
          {removing
            ? 'Removing your player API key turns off automatic refresh. You can add it again later.'
            : hasApiKey
              ? apiKeyValid
                ? 'Your player API key is saved. Enter a new key to replace it and refresh your balances.'
                : 'Tacticus rejected the saved key. Replace it to resume syncing.'
              : 'Save a personal player API key to sync your token and bomb balances and enable automatic refresh.'}
        </RadixDialogDescription>
        {removing ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              ref={keep}
              className={secondary}
              disabled={busy}
              onClick={() => ask(false)}
            >
              Keep key
            </button>
            <button
              type="button"
              disabled={busy}
              className={danger}
              onClick={async () => {
                await deleteApiKey()
                confirmRemoval(false)
              }}
            >
              {deletingKey ? 'Removing…' : 'Confirm removal'}
            </button>
          </div>
        ) : (
          <form
            method="post"
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!busy && apiKey.trim()) void saveApiKey()
            }}
          >
            <div>
              <label
                htmlFor={field}
                className="block pb-1 text-sm font-semibold"
              >
                Player API key
              </label>
              <input
                id={field}
                type="password"
                className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base text-(--input-text)"
                value={apiKey}
                disabled={busy}
                onChange={(e) => setApiKey(e.currentTarget.value)}
                placeholder={
                  hasApiKey ? 'New player API key' : 'Paste your player API key'
                }
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
              />
              <a
                href={TACTICUS_SITE}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-2"
              >
                Open Tacticus API <ExternalLink size={15} aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
            {lastSuccessfulSync && (
              <p className="text-xs text-secondary-wh40k">
                Last synced {lastSuccessfulSync.toLocaleString()}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                className={secondary}
                type="button"
                onClick={close}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !apiKey.trim()}
                className="min-h-11 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 text-sm font-semibold text-on-cta-wh40k hover:filter-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingKey ? 'Saving…' : hasApiKey ? 'Replace key' : 'Save key'}
              </button>
            </div>
            {hasApiKey && (
              <div className="border-t border-(--card-border) pt-3">
                <button
                  type="button"
                  ref={remove}
                  className={danger}
                  disabled={busy}
                  onClick={() => ask(true)}
                >
                  Remove key
                </button>
              </div>
            )}
          </form>
        )}
        {saveStatus.type && !removing && (
          <div
            role={saveStatus.type === 'error' ? 'alert' : 'status'}
            className="flex items-start gap-2 rounded-lg border border-(--card-border) p-2 text-sm wrap-anywhere"
          >
            <StatusMessageIcon
              type={saveStatus.type}
              className="mt-0.5 size-4 shrink-0"
            />
            {saveStatus.message}
          </div>
        )}
      </RadixDialogContent>
    </RadixDialog>
  )
}
