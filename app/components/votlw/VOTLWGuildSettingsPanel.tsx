'use client'
import { useId, useState } from 'react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import type { UserRole } from '@tacticus/app-core/types'
import type { UpdateVOTLWSettingsInput } from './actions'
import { sameRule, validCutoff, type AwardRuleSnapshot } from './award-settings'

type Props = {
  guildCode: string
  userRole: UserRole
  initialApplyTokenOffenderFiltering: boolean
  initialOffenderThreshold: number | null
  initialAbuserThreshold: number | null
  saveAction: (
    input: UpdateVOTLWSettingsInput
  ) => Promise<{ success: boolean; conflict?: boolean }>
  onSettingsSaved?: () => void
  onRefresh?: () => void
}

const fields = (rule: AwardRuleSnapshot) => ({
  enabled: rule.applyTokenOffenderFiltering,
  offender: String(rule.tokenOffenderThreshold ?? 4),
  abuser: String(rule.tokenAbuserThreshold ?? 5)
})

export default function VOTLWGuildSettingsPanel({
  guildCode,
  userRole,
  initialApplyTokenOffenderFiltering,
  initialOffenderThreshold,
  initialAbuserThreshold,
  saveAction,
  onSettingsSaved,
  onRefresh
}: Props) {
  const id = useId()
  const incoming: AwardRuleSnapshot = {
    applyTokenOffenderFiltering: initialApplyTokenOffenderFiltering,
    tokenOffenderThreshold: initialOffenderThreshold,
    tokenAbuserThreshold: initialAbuserThreshold
  }
  const [seen, setSeen] = useState(incoming)
  const [base, setBase] = useState(incoming)
  const [draft, setDraft] = useState(() => fields(incoming))
  const [status, setStatus] = useState<
    'idle' | 'saving' | 'saved' | 'failed' | 'conflict'
  >('idle')
  const busy = status === 'saving'
  const current = fields(base)
  const offender = Number(draft.offender)
  const abuser = Number(draft.abuser)
  const dirty =
    current.enabled !== draft.enabled ||
    Number(current.offender) !== offender ||
    Number(current.abuser) !== abuser
  const invalidPrimary = !validCutoff(offender, base.tokenOffenderThreshold)
  const invalidSecondary = !validCutoff(abuser, base.tokenAbuserThreshold)
  const problem =
    invalidPrimary || invalidSecondary
      ? 'Enter whole numbers from 1 to 14 for new thresholds.'
      : abuser < offender
        ? 'The abuser threshold must be at least as high as the offender threshold.'
        : null
  if (userRole !== 'officer' && userRole !== 'leader') return null
  // Adopt a refresh only when it cannot discard edits. A delayed refresh
  // must not reset a locally confirmed save back to the previous values.
  if (!busy && !sameRule(seen, incoming)) {
    setSeen(incoming)
    if (!sameRule(incoming, base)) {
      if (dirty) setStatus('conflict')
      else {
        setBase(incoming)
        setDraft(fields(incoming))
        setStatus('idle')
      }
    }
  }
  const change = (patch: Partial<typeof draft>) => {
    setDraft({ ...draft, ...patch })
    if (status !== 'conflict') setStatus('idle')
  }
  const reset = () => {
    const next = status === 'conflict' ? incoming : base
    setBase(next)
    setDraft(fields(next))
    setStatus('idle')
  }
  const save = async () => {
    if (busy || !dirty || problem || status === 'conflict') return
    setStatus('saving')
    const next = {
      applyTokenOffenderFiltering: draft.enabled,
      tokenOffenderThreshold: offender,
      tokenAbuserThreshold: abuser
    }
    try {
      const result = await saveAction({ guildCode, expected: base, ...next })
      if (!result.success) {
        setStatus(result.conflict ? 'conflict' : 'failed')
        if (result.conflict) onRefresh?.()
        return
      }
    } catch {
      setStatus('failed')
      return
    }
    setBase(next)
    setDraft(fields(next))
    setStatus('saved')
    onSettingsSaved?.()
  }
  return (
    <details className="group min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) text-primary-wh40k">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-xl px-(--kit-pad) text-sm font-bold hover:bg-(--hover-bg) [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal className="size-4" aria-hidden />
        Award settings
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 group-open:rotate-180"
        />
      </summary>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        noValidate
        className="grid gap-3 border-t border-(--card-border) p-(--kit-pad)"
      >
        <p className="text-sm text-secondary-wh40k">
          These settings apply to the whole guild across seasons. Changes can
          affect past results.
        </p>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-(--bg-secondary) px-3 py-2 text-sm font-semibold">
          <input
            type="checkbox"
            role="switch"
            checked={draft.enabled}
            disabled={busy}
            onChange={(e) => change({ enabled: e.target.checked })}
            className="size-5 shrink-0 cursor-pointer accent-(--accent)"
          />
          Filter after the season
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {(['offender', 'abuser'] as const).map((key) => {
            const primary = key === 'offender'
            const original = Number(current[key])
            return (
              <div key={key} className="min-w-0">
                <label htmlFor={id + key} className="text-sm font-semibold">
                  {primary ? 'Offender threshold' : 'Abuser threshold'}
                </label>
                <div className="my-1 flex items-center gap-3">
                  <input
                    id={id + key}
                    type="number"
                    inputMode="numeric"
                    step="1"
                    min="1"
                    max={
                      original > 14 && original === Number(draft[key])
                        ? original
                        : 14
                    }
                    required
                    disabled={busy}
                    value={draft[key]}
                    onChange={(e) => change({ [key]: e.target.value })}
                    aria-invalid={
                      primary
                        ? invalidPrimary
                        : invalidSecondary || abuser < offender
                    }
                    aria-describedby={
                      id +
                      key +
                      '-hint' +
                      (problem ? ' ' + id + '-problem' : '')
                    }
                    className="min-h-11 w-24 rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base font-semibold text-(--input-text) tabular-nums"
                  />
                  <span className="text-sm text-secondary-wh40k">
                    missed tokens
                  </span>
                </div>
                <p
                  id={id + key + '-hint'}
                  className="text-sm text-secondary-wh40k"
                >
                  {primary
                    ? 'With filtering on, missing this many tokens or more rules a player out of stage awards.'
                    : 'Flags missed tokens in guild reports. This cutoff does not affect awards.'}{' '}
                  {original > 14
                    ? 'Keep the saved value of ' + original + ' or enter 1–14.'
                    : 'Enter 1–14.'}
                </p>
              </div>
            )
          })}
        </div>
        {problem && (
          <p
            id={id + '-problem'}
            role="alert"
            className="text-sm font-semibold text-(--danger)"
          >
            {problem}
          </p>
        )}
        {status === 'conflict' && (
          <p role="alert" className="text-sm font-semibold">
            The saved settings may have changed. Refresh awards, then use the
            latest settings to review them. Your edits are still here.
          </p>
        )}
        {status === 'failed' && (
          <p role="alert" className="text-sm font-semibold">
            We couldn’t confirm the save. Your edits are still here. Try again
            or refresh awards.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p role="status" className="mr-auto text-sm text-secondary-wh40k">
            {busy
              ? 'Saving…'
              : status === 'saved'
                ? 'Settings saved.'
                : dirty
                  ? 'Unsaved changes'
                  : ''}
          </p>
          {(dirty || status === 'conflict') && (
            <Button
              variant="outline"
              type="button"
              disabled={busy}
              onClick={reset}
              className="min-h-11 text-sm"
            >
              {status === 'conflict'
                ? 'Use latest settings'
                : 'Discard changes'}
            </Button>
          )}
          <Button
            type="submit"
            disabled={!dirty || busy || !!problem || status === 'conflict'}
            className="min-h-11 text-sm"
          >
            Save settings
          </Button>
        </div>
      </form>
    </details>
  )
}
