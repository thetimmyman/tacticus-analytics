'use client'

import { useId, useState } from 'react'
import { Check, Loader2, Minus, Plus, Save } from 'lucide-react'
import { saveTargetToken } from '@/app/lib/boss-ops/persist-target-token'
import { asEncounterId } from '@/app/lib/boss-ops/identity'
import type { SaveStatus } from '@/app/lib/boss-ops/encounter-ops-types'
import type {
  SeasonalBossCardData,
  SeasonalEncounterData
} from '../../seasonal-hub-utils'

const stepClass =
  'inline-grid size-11 shrink-0 place-items-center rounded-lg border border-(--card-border) bg-(--bg-secondary) text-primary-wh40k enabled:hover:bg-(--hover-bg) disabled:opacity-50'

export function TargetTokenControl({
  card,
  encounter,
  locked,
  draft,
  onEdit,
  onSaved,
  onSaving
}: {
  card: SeasonalBossCardData
  encounter: SeasonalEncounterData
  locked: boolean
  draft: string | undefined
  onEdit: (value: string | undefined) => void
  onSaved: (value: number) => void
  onSaving: (value: boolean) => void
}) {
  const id = useId()
  const [status, setStatus] = useState<SaveStatus>('idle')
  const saved = encounter.targetToken?.targetTokens
  const value = draft ?? String(saved ?? '')
  const amount = Number(value)
  const valid =
    /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) &&
    Number.isFinite(amount) &&
    amount > 0
  const changed = draft !== undefined && value !== String(saved ?? '')
  const invalid = changed && !valid
  const busy = locked || status === 'saving'
  const name = encounter.bossName
  const edit = (next: string) => {
    setStatus('idle')
    onEdit(next === String(saved ?? '') ? undefined : next)
  }
  const reset = () => {
    onEdit(undefined)
    setStatus('idle')
    document.getElementById(id)?.focus()
  }
  const adjust = (direction: number) => {
    const base = valid ? amount : (saved ?? 0)
    const next = Number((base + direction).toPrecision(15))
    if (Number.isFinite(next) && next > 0) edit(String(next))
  }
  const save = async () => {
    if (busy || !changed || !valid || amount === saved) return
    onSaving(true)
    setStatus('saving')
    try {
      // Omit skip and notes. Each has a separate editor.
      await saveTargetToken({
        bossType: card.bossType,
        rarity: card.rarity,
        set: card.setNumber + 1,
        encounterId: asEncounterId(encounter.encounterIndex),
        targetTokens: amount,
        seasonNumber: String(card.seasonNumber)
      })
      onSaved(amount)
      onEdit(undefined)
      setStatus('saved')
    } catch {
      setStatus('error')
    } finally {
      onSaving(false)
    }
  }
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-primary-wh40k">
        <span className="sr-only">{name} </span>
        <span className="inline-block first-letter:uppercase">
          target tokens
        </span>
      </label>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <div className="flex min-w-[min(100%,11.5rem)] flex-[1_1_11.5rem] items-center gap-1.5 sm:max-w-56">
          <button
            type="button"
            disabled={busy || !valid || amount <= 1}
            className={stepClass}
            aria-label={'Decrease target tokens for ' + name}
            onClick={() => adjust(-1)}
          >
            <Minus className="size-4" aria-hidden />
          </button>
          <input
            id={id}
            value={value}
            disabled={busy}
            inputMode="decimal"
            placeholder="—"
            aria-invalid={invalid || undefined}
            aria-describedby={id + '-message'}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing)
                void save()
            }}
            className="min-h-11 w-20 min-w-20 flex-1 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-1 text-center text-base font-semibold tabular-nums text-primary-wh40k aria-invalid:border-(--danger)"
          />
          <button
            type="button"
            disabled={busy}
            className={stepClass}
            aria-label={'Increase target tokens for ' + name}
            onClick={() => adjust(1)}
          >
            <Plus className="size-4" aria-hidden />
          </button>
        </div>
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy || !changed || !valid || amount === saved}
          aria-label={'Save target tokens for ' + name}
          title="Save target tokens"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--accent) px-2 text-sm font-semibold text-on-accent-wh40k enabled:hover:bg-(--accent-fill-hover) disabled:bg-(--bg-secondary) disabled:text-secondary-wh40k"
        >
          {status === 'saving' ? (
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden />
          ) : status === 'saved' ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Save className="size-4" aria-hidden />
          )}
          <span className="hidden sm:inline">Save target</span>
        </button>
        {changed && (
          <button
            type="button"
            disabled={busy}
            onClick={reset}
            className="min-h-11 rounded-lg px-2 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)"
          >
            Reset target
          </button>
        )}
      </div>
      <p
        id={id + '-message'}
        role={invalid || status === 'error' ? 'alert' : 'status'}
        className="text-xs leading-snug text-secondary-wh40k"
      >
        {invalid
          ? 'Enter a token amount greater than zero.'
          : status === 'error'
            ? 'Could not save the target. Check your connection and try again.'
            : status === 'saving'
              ? 'Saving target…'
              : status === 'saved'
                ? 'Target saved.'
                : changed
                  ? amount === saved
                    ? 'Already saved. Reset to use the saved format.'
                    : 'Unsaved target. Save it separately from Herald.'
                  : 'Saving the target keeps the current skip setting.'}
      </p>
    </div>
  )
}
