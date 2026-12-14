import { useId, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, EmptyState } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { configKey, RulesConflict, scoringRules } from './useMemberReport'
import { RosterAccessError, field } from './roster-development-model'
import {
  SOURCE_LABELS,
  reportKey,
  type ScoringConfigResponse,
  type RuleDraft,
  type FormFields
} from './member-gap-analysis-shared'

function fieldsFor(data: ScoringConfigResponse): FormFields {
  const config = data.config
  return {
    primary_source: config.primary_source,
    strength_target_rarity_set: data.configured_stage || '',
    tier_optimal_pct: String(config.tier_optimal_pct),
    tier_strong_pct: String(config.tier_strong_pct),
    tier_suitable_pct: String(config.tier_suitable_pct)
  }
}
const tiers = [
  ['tier_optimal_pct', 'Optimal'],
  ['tier_strong_pct', 'Strong'],
  ['tier_suitable_pct', 'Suitable']
] as const

function SavedRules({ data }: { data: ScoringConfigResponse }) {
  return (
    <p className="mt-1 text-sm text-secondary-wh40k">
      {SOURCE_LABELS[data.config.primary_source]} ·{' '}
      {data.configured_stage || 'Default stage'} ·{' '}
      {tiers
        .map(([key, label]) => label + ' ' + data.config[key] + '%')
        .join(' · ')}
    </p>
  )
}

export function MemberGapAnalysisScoringSettings({
  guild,
  draft,
  onDraft,
  onClose,
  onSaved
}: {
  guild: string
  draft: RuleDraft | null
  onDraft: (value: RuleDraft | null) => void
  onClose: () => void
  onSaved: () => void
}) {
  const title = useId()
  const client = useQueryClient()
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: configKey(guild),
    queryFn: ({ signal }) => scoringRules(guild, { signal }),
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false
  })
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const [problem, setProblem] = useState('')
  const [conflict, setConflict] = useState(false)
  const review = useRef<HTMLDivElement>(null)
  const locked = saving || isFetching
  const changed = !!(
    draft &&
    data &&
    (conflict || draft.version !== data.updated_at)
  )
  const denied = error instanceof RosterAccessError
  const base = data ? fieldsFor(data) : null
  const values = base ? { ...base, ...draft?.changes } : null
  const badNumber =
    !!values &&
    tiers.some(
      ([key]) => !/^\d{1,3}$/.test(values[key]) || Number(values[key]) > 100
    )
  const wrongOrder =
    !!values &&
    (Number(values.tier_optimal_pct) < Number(values.tier_strong_pct) ||
      Number(values.tier_strong_pct) < Number(values.tier_suitable_pct))
  const badStage = !!(
    values?.strength_target_rarity_set &&
    !data?.available_rarity_sets.includes(values.strength_target_rarity_set)
  )
  const validation = badNumber
    ? 'Enter a whole percentage from 0 to 100 in each field.'
    : wrongOrder
      ? 'Optimal must be at least Strong, and Strong at least Suitable.'
      : badStage
        ? 'Choose a stage that is still available.'
        : ''
  function update(changes: Partial<FormFields>) {
    if (!data || !base) return
    const edits = { ...changes }
    for (const key of Object.keys(edits) as (keyof FormFields)[])
      if (edits[key] === base[key]) delete edits[key]
    setProblem('')
    setConflict(false)
    onDraft(
      Object.keys(edits).length
        ? { guild, version: data.updated_at, changes: edits }
        : null
    )
  }
  async function save() {
    if (
      !data?.can_edit ||
      !draft ||
      !values ||
      validation ||
      locked ||
      pending.current ||
      changed ||
      error
    )
      return
    pending.current = true
    setSaving(true)
    setProblem('')
    try {
      const next = await scoringRules(guild, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expected_updated_at: draft.version,
          primary_source: values.primary_source,
          strength_target_rarity_set: values.strength_target_rarity_set || null,
          tier_optimal_pct: Number(values.tier_optimal_pct),
          tier_strong_pct: Number(values.tier_strong_pct),
          tier_suitable_pct: Number(values.tier_suitable_pct)
        })
      })
      client.setQueryData(configKey(guild), next)
      void client.invalidateQueries({ queryKey: reportKey(guild) })
      onSaved()
    } catch (reason) {
      if (reason instanceof RulesConflict) {
        setConflict(true)
        await refetch()
        requestAnimationFrame(() => review.current?.focus())
      } else {
        setProblem(
          reason instanceof RosterAccessError
            ? 'Officer access is required to save these rules.'
            : 'Couldn’t confirm the save. Your draft is still here. Try again.'
        )
      }
    } finally {
      pending.current = false
      setSaving(false)
    }
  }
  return (
    <ModalShell
      size="md"
      titleId={title}
      onClose={saving ? undefined : onClose}
    >
      <header>
        <h2 id={title} className="text-lg font-bold">
          Scoring rules
        </h2>
        <p className="mt-1 text-sm text-secondary-wh40k">
          These settings apply to the whole guild.
        </p>
      </header>
      {error ? (
        <EmptyState
          size="sm"
          title={
            denied ? 'Officer access required' : 'Couldn’t load scoring rules'
          }
          action={
            <Button
              variant="outline"
              className="min-h-11"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              Retry settings
            </Button>
          }
        >
          {draft
            ? 'Your draft is still here.'
            : 'Close to return to member scores.'}
        </EmptyState>
      ) : !data || !values ? (
        <p role="status">Loading scoring rules…</p>
      ) : !data.can_edit ? (
        <div className="text-sm">
          <strong>View only</strong>
          <SavedRules data={data} />
        </div>
      ) : (
        <>
          {changed && (
            <div
              role="alert"
              ref={review}
              tabIndex={-1}
              className="rounded-lg border border-(--accent) bg-(--bg-secondary) p-3 text-sm"
            >
              <strong>Another officer changed these settings</strong>
              <p>
                Review the saved rules below. Keep your edits to apply only the
                fields you changed, or use the saved version.
              </p>
              <SavedRules data={data} />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="min-h-11 text-sm"
                  disabled={locked}
                  onClick={() => update(draft?.changes ?? {})}
                >
                  Keep my edits
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11 text-sm"
                  disabled={locked}
                  onClick={() => update({})}
                >
                  Use saved settings
                </Button>
              </div>
            </div>
          )}
          <fieldset
            disabled={locked || changed}
            className="grid min-w-0 gap-3 text-sm"
          >
            <label className="grid min-w-0 gap-1 font-semibold">
              Preferred source
              <select
                className={field + ' w-full font-normal'}
                value={values.primary_source}
                onChange={(event) =>
                  update({
                    ...draft?.changes,
                    primary_source: event.target.value
                  })
                }
              >
                <option value="playbook">Boss Playbooks</option>
                <option value="global_thresholds">Global thresholds</option>
              </select>
            </label>
            <p className="text-xs text-secondary-wh40k">
              {values.primary_source === 'playbook'
                ? 'Use playbook requirements first. If none are available, use global thresholds.'
                : 'Use global thresholds first. If no qualifying targets are available, use playbooks.'}
            </p>
            <label className="grid min-w-0 gap-1 font-semibold">
              Stage for global thresholds
              <select
                className={field + ' w-full font-normal'}
                value={values.strength_target_rarity_set}
                onChange={(event) =>
                  update({
                    ...draft?.changes,
                    strength_target_rarity_set: event.target.value
                  })
                }
              >
                <option value="">
                  Default
                  {data.default_rarity_set
                    ? ' (' + data.default_rarity_set + ')'
                    : ''}
                </option>
                {badStage && (
                  <option disabled value={values.strength_target_rarity_set}>
                    Unavailable stage
                  </option>
                )}
                {data.available_rarity_sets.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-2 border-t border-(--card-border) pt-3">
              <h3 className="font-semibold">Minimum score (%)</h3>
              <div className="grid min-w-0 grid-cols-3 gap-2">
                {tiers.map(([key, label]) => (
                  <label
                    className="grid min-w-0 gap-1 text-xs font-medium"
                    key={key}
                  >
                    {label}
                    <input
                      className={field + ' w-full tabular-nums'}
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={values[key]}
                      aria-invalid={badNumber || wrongOrder}
                      onChange={(event) =>
                        update({ ...draft?.changes, [key]: event.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
              {validation ? (
                <p role="alert" className="text-sm text-(--danger)">
                  {validation}
                </p>
              ) : (
                <p className="text-xs text-secondary-wh40k">
                  Scores below {Number(values.tier_suitable_pct)}% are Weak.
                  Coach highlight marks Strong targets.
                </p>
              )}
            </div>
          </fieldset>
          {problem && (
            <p role="alert" className="text-sm">
              {problem}
            </p>
          )}
          {!changed && (
            <div className="grid gap-2 border-t border-(--card-border) pt-3 text-sm">
              {draft && (
                <p className="text-xs text-secondary-wh40k">
                  Unsaved changes stay here if you close this dialog.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                {draft && (
                  <Button
                    variant="ghost"
                    className="mr-auto min-h-11 text-sm"
                    disabled={locked}
                    onClick={() => update({})}
                  >
                    Discard edits
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="min-h-11 text-sm"
                  disabled={saving}
                  onClick={onClose}
                >
                  Close
                </Button>
                <Button
                  className="min-h-11 text-sm"
                  disabled={!draft || locked || !!validation}
                  onClick={() => void save()}
                >
                  {saving ? 'Saving…' : 'Save settings'}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </ModalShell>
  )
}
