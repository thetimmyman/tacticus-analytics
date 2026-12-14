'use client'
import { ChevronDown } from 'lucide-react'
import { ApiKeyModal } from './ApiKeyModal'
import type { usePlayerApiKeyManagement } from './usePlayerApiKeyManagement'

export function ApiKeyPanel({
  connection
}: {
  connection: ReturnType<typeof usePlayerApiKeyManagement>
}) {
  const { autoRefresh, setAutoRefresh, hasApiKey, apiKeyValid } = connection
  return (
    <div className="space-y-2">
      {hasApiKey && !apiKeyValid && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-sm"
        >
          Tacticus keeps rejecting your saved API key, so live sync has stopped.
          Save a new key to resume it.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-(--card-border) pt-2">
        {hasApiKey && apiKeyValid ? (
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="size-5 accent-(--primary)"
            />
            Auto-refresh every minute
          </label>
        ) : (
          <p className="flex-1 basis-28 text-xs text-secondary-wh40k">
            Auto-refresh needs a valid player API key.
          </p>
        )}
        <ApiKeyModal connection={connection} />
      </div>
      <details className="group text-sm">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium hover:underline">
          How Token Tracking Works
          <ChevronDown
            size={16}
            className="shrink-0 group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <ul className="max-w-prose list-disc space-y-1 pl-5 leading-relaxed text-secondary-wh40k">
          <li>
            Players start each season with 2 tokens and can spend up to 28.
          </li>
          <li>
            Tokens regenerate 1 every 12 hours, up to 3. Refills pause at the
            cap.
          </li>
          <li>Bombs refill every 18 hours.</li>
          <li>
            Live readings use a linked player key. Estimated readings use
            recorded battles. A dash means the time is unknown.
          </li>
        </ul>
      </details>
    </div>
  )
}
