'use client'
import Link from 'next/link'
import { useEffect, useId, useRef } from 'react'
import { ArrowDown, ArrowRight, Check, Save } from 'lucide-react'
import {
  Button,
  Panel,
  SegmentedToggle,
  Skeleton,
  Switch
} from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { useStrategy } from '../config/useStrategy'
import { levels } from './battlefields'
import { WarReadNotice } from './WarReadNotice'
import { WarZoneIcon } from './WarZoneIcon'

const choices = [{ label: 'Auto', value: 'auto' }, ...levels]
const planner = (
  <Link
    href="/wars/maps?view=zones"
    prefetch={false}
    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4"
  >
    Open Zone Planner <ArrowRight aria-hidden className="size-4" />
  </Link>
)
export default function WarStrategy({
  guildCode,
  canManage
}: {
  guildCode: string
  canManage: boolean
}) {
  if (!canManage)
    return (
      <Panel title="Guild strategy" headingLevel={2}>
        <p className="text-sm">
          Officers and leaders manage the guild strategy. You can view
          assignments and compare them with the live war.
        </p>
        {planner}
      </Panel>
    )
  return <StrategyEditor guildCode={guildCode} />
}

function StrategyEditor({ guildCode }: { guildCode: string }) {
  const id = useId()
  const {
    current,
    values,
    change,
    decision,
    confirm,
    feedback,
    conflict,
    busy,
    dirty,
    ask,
    save
  } = useStrategy(guildCode)
  const notice = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const active = document.activeElement
    if (feedback && (active === document.body || active?.matches(':disabled')))
      notice.current?.focus()
  }, [feedback])
  const failure = current.error && (
    <WarReadNotice
      area="strategy"
      stale={!!current.data}
      busy={current.isFetching}
      retry={() => void current.refetch()}
    />
  )
  if (!values)
    return (
      failure || (
        <div role="status">
          <span className="sr-only">Loading strategy…</span>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )
    )

  const chosen = levels.find(
    (option) => Number(option.value) === values.preferred_battlefield_level
  )
  const saving = busy === 'saving'
  const reload = decision === 'reload'
  return (
    <div className="space-y-(--kit-gap)">
      {failure}
      <Panel
        title="Guild strategy"
        headingLevel={2}
        meta="For officers and leaders"
        className="[&>div:first-child]:items-center [&>div:first-child>div:first-child]:basis-32 [&>div:first-child>div:first-child]:grow [&>div:first-child>div:last-child]:basis-auto"
        actions={
          dirty ? (
            <button
              type="button"
              onClick={() => notice.current?.focus()}
              className="inline-flex min-h-11 min-w-0 items-center justify-end gap-2 text-sm font-semibold underline underline-offset-4"
            >
              Unsaved changes <ArrowDown aria-hidden className="size-4" />
            </button>
          ) : (
            planner
          )
        }
      >
        <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-2">
            <h3 className="text-sm font-semibold">Zone Planner default</h3>
            <SegmentedToggle
              label="Zone Planner default"
              value={String(values.preferred_battlefield_level ?? 'auto')}
              disabled={!!busy}
              options={choices}
              onChange={(v) =>
                change({
                  preferred_battlefield_level: v === 'auto' ? null : Number(v)
                })
              }
              className="grid w-full grid-cols-6 max-[22rem]:gap-0 [&_button]:min-h-11 [&_button]:px-0.5 sm:[&_button]:px-1 sm:[&_button]:text-sm"
            />
            <div className="flex min-h-18 items-center gap-3 rounded-lg border border-(--card-border) bg-linear-to-r from-(--bg-secondary) to-(--card-bg) p-2.5">
              <WarZoneIcon zoneType="HQ" />
              <div className="min-w-0" role="status">
                <p className="text-sm font-semibold">
                  {chosen
                    ? chosen.name + ' · ' + chosen.factor + '× multiplier'
                    : 'Automatic selection'}
                </p>
                <p className="mt-0.5 text-xs text-secondary-wh40k">
                  {chosen
                    ? 'Start at ' +
                      chosen.label +
                      '. You can still try other levels in the planner.'
                    : 'Use the live level when available, then the roster suggestion or BF3.'}
                </p>
              </div>
            </div>
            <div className="divide-y divide-(--card-border)">
              {(
                [
                  [
                    'auto_pick_battlefield_level',
                    'Auto-pick battlefield level'
                  ],
                  ['war_notifications_enabled', 'War notifications']
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  htmlFor={id + key}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm"
                >
                  {label}
                  <Switch
                    id={id + key}
                    aria-label={label}
                    disabled={!!busy}
                    checked={values[key]}
                    onCheckedChange={(on) => change({ [key]: on })}
                    className="shrink-0"
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-secondary-wh40k">
              These preferences are saved in Analytics. They don’t change
              settings in the game.
            </p>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <label className="text-sm font-semibold" htmlFor={id + 'notes'}>
              Strategy notes
            </label>
            <textarea
              value={values.strategy_notes}
              disabled={!!busy}
              id={id + 'notes'}
              onChange={(e) => change({ strategy_notes: e.target.value })}
              placeholder="Record zone priorities, reserves and handoffs."
              className="min-h-36 w-full flex-1 resize-y rounded-lg border border-(--card-border) bg-(--input-bg) p-3 text-base sm:text-sm sm:leading-relaxed"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-3">
          <p
            ref={notice}
            tabIndex={-1}
            role={conflict || feedback === 'error' ? 'alert' : 'status'}
            className={
              'flex min-w-0 flex-1 items-center gap-1.5 text-sm ' +
              (conflict || feedback === 'error' ? 'basis-52' : 'basis-36')
            }
          >
            {conflict && !busy ? (
              <>
                {feedback === 'reload-error'
                  ? 'Couldn’t reload. Your edits are intact.'
                  : 'The saved strategy changed. Copy any notes you want to keep before reloading.'}
              </>
            ) : feedback === 'error' ? (
              'Couldn’t save the strategy. Your edits are intact. Try again.'
            ) : busy ? (
              saving ? (
                'Saving strategy…'
              ) : (
                'Reloading strategy…'
              )
            ) : dirty ? (
              'Ready to save'
            ) : feedback === 'saved' ? (
              <>
                <Check aria-hidden className="size-4" />
                Strategy saved.
              </>
            ) : feedback === 'discarded' ? (
              'Changes discarded.'
            ) : feedback === 'reloaded' ? (
              'Latest strategy loaded.'
            ) : current.data?.exists ? (
              'Saved strategy'
            ) : (
              'No saved strategy yet'
            )}
          </p>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {dirty && !conflict && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-sm"
                disabled={!!busy}
                onClick={() => ask('discard')}
              >
                Discard
              </Button>
            )}
            {conflict ? (
              <Button
                type="button"
                className="min-h-11 text-sm"
                disabled={!!busy}
                onClick={() => ask('reload')}
              >
                Reload strategy
              </Button>
            ) : (
              <Button
                type="button"
                className="min-h-11 gap-2 text-sm"
                disabled={!dirty || !!busy || current.isError}
                onClick={save}
              >
                <Save className="size-4" aria-hidden /> Save strategy
              </Button>
            )}
          </div>
        </div>
      </Panel>
      {decision && (
        <ModalShell
          size="sm"
          titleId={id + 'confirm'}
          onClose={() => ask()}
          showCloseButton={!busy}
          closeLabel="Keep changes"
        >
          <h2 id={id + 'confirm'} className="text-lg font-bold">
            {reload ? 'Reload strategy?' : 'Discard changes?'}
          </h2>
          <p className="text-sm">
            Your unsaved notes and preference changes will be lost.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              className="min-h-11 text-sm"
              type="button"
              variant="outline"
              disabled={!!busy}
              onClick={() => ask()}
            >
              Keep editing
            </Button>
            <Button
              className="min-h-11 text-sm"
              type="button"
              disabled={!!busy}
              onClick={confirm}
            >
              {busy
                ? 'Reloading…'
                : reload
                  ? 'Discard and reload'
                  : 'Discard changes'}
            </Button>
          </div>
        </ModalShell>
      )}
    </div>
  )
}
