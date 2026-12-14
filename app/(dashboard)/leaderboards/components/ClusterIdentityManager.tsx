'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button, Panel } from '@tacticus/ui-kit'
import { ArrowUpRight, Clock3, Pencil } from 'lucide-react'
import { dbClient } from '@/app/lib/db/client'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { ClusterCrest } from './cluster-management/components/ClusterCrest'
import {
  fieldStyle,
  labelStyle,
  primaryStyle
} from './cluster-management/components/GuildDialog'
import {
  clusterIdentityDraft,
  colors,
  identityChanges,
  identityErrors,
  isHex,
  publicLink,
  type IdentityDraft,
  type IdentityKey,
  type ClusterIdentity
} from './cluster-management/identity'

type Props = { clusterCode: string; isAdmin: boolean }
export default function ClusterIdentityManager(props: Props) {
  return <Identity key={props.clusterCode + '-' + props.isAdmin} {...props} />
}
function Identity({ clusterCode, isAdmin }: Props) {
  const [current, setCurrent] = useState<ClusterIdentity | null>(null)
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    async function read() {
      try {
        const { data, error } = await dbClient()
          .from('clusters')
          .select(
            'id, cluster_code, display_name, short_name, tagline, description, time_zone, website_url, discord_invite_url, primary_color, secondary_color, accent_color'
          )
          .eq('cluster_code', clusterCode)
          .single()
        if (error || !data || data.cluster_code !== clusterCode)
          throw new Error('Identity unavailable')
        if (active) setCurrent(data)
      } catch {
        if (active) setFailed(true)
      }
    }
    void read()
    return () => {
      active = false
    }
  }, [clusterCode, attempt])
  if (failed)
    return (
      <Panel>
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
        >
          Couldn’t load this cluster’s identity.
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              setFailed(false)
              retry((n) => n + 1)
            }}
          >
            Retry identity
          </Button>
        </div>
      </Panel>
    )
  if (!current)
    return (
      <p role="status" className="py-4 text-sm text-secondary-wh40k">
        Loading cluster identity…
      </p>
    )
  return <Editor current={current} isAdmin={isAdmin} onSaved={setCurrent} />
}

function Preview({
  draft,
  code,
  editing
}: {
  draft: IdentityDraft
  code: string
  editing: boolean
}) {
  return (
    <Panel
      flush
      className="bg-[radial-gradient(ellipse_at_14%_28%,color-mix(in_srgb,var(--accent)_11%,transparent),transparent_64%)]"
    >
      <div
        className={
          'flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 p-(--kit-pad) ' +
          (editing ? 'xl:flex-col xl:items-stretch xl:gap-y-3' : '')
        }
      >
        <div className="mx-auto shrink-0 text-secondary-wh40k">
          <ClusterCrest draft={draft} code={code} />
        </div>
        <div className="min-w-0 flex-[1_1_12rem] space-y-1.5 text-center wrap-anywhere text-primary-wh40k sm:text-left xl:grow xl:basis-auto">
          <p className="text-xs font-semibold text-secondary-wh40k">
            {editing ? 'Preview · ' : ''}
            {code}
            {draft.short_name.trim() && draft.short_name.trim() !== code
              ? ' / ' + draft.short_name.trim()
              : ''}
          </p>
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
            {draft.display_name.trim() || code}
          </h2>
          {draft.tagline.trim() && (
            <p className="text-sm font-medium text-secondary-wh40k">
              {draft.tagline.trim()}
            </p>
          )}
          {draft.time_zone && (
            <div className="flex items-center justify-center gap-1.5 text-xs text-secondary-wh40k sm:justify-start">
              <Clock3 className="size-3.5 shrink-0" aria-hidden />
              <span>{draft.time_zone}</span>
            </div>
          )}
        </div>
      </div>
      <div className="flex h-1.5" aria-hidden>
        {colors.map(({ key, sample }) => (
          <span
            key={key}
            className={key === 'primary_color' ? 'flex-3' : 'flex-1'}
            style={{
              backgroundColor: isHex(draft[key].trim())
                ? draft[key].trim()
                : sample
            }}
          />
        ))}
      </div>
    </Panel>
  )
}

function Contacts({ draft }: { draft: IdentityDraft }) {
  return (
    <div className="grid min-w-0 gap-(--kit-gap) sm:grid-cols-2">
      <Panel title="About this cluster" headingLevel={2}>
        <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-primary-wh40k">
          {draft.description || 'No description yet.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
          {(
            [
              ['website_url', 'Website'],
              ['discord_invite_url', 'Discord invite']
            ] as const
          ).map(([key, label]) => {
            const link = publicLink(draft[key])
            return link ? (
              <a
                key={key}
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-wh40k underline underline-offset-4"
              >
                {label}
                <span className="sr-only"> (opens a new tab)</span>
                <ArrowUpRight aria-hidden className="size-4" />
              </a>
            ) : (
              <span
                key={key}
                className="inline-flex min-h-11 items-center text-sm text-secondary-wh40k"
              >
                {label} {draft[key] ? 'unavailable' : 'not set'}
              </span>
            )
          })}
        </div>
      </Panel>
      <Panel title="Cluster colors" headingLevel={2}>
        <dl className="grid grid-cols-3 gap-2">
          {colors.map(({ key, label, sample }) => (
            <div key={key} className="min-w-0">
              <dt className="text-xs text-secondary-wh40k">
                {label.replace(' color', '')}
              </dt>
              <dd className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums text-primary-wh40k">
                <span
                  className="h-9 w-full rounded-lg border border-(--card-border)"
                  style={{
                    backgroundColor: isHex(draft[key]) ? draft[key] : sample
                  }}
                />
                {isHex(draft[key]) ? draft[key].toUpperCase() : 'Preview'}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  )
}

function Editor({
  current,
  isAdmin,
  onSaved
}: {
  current: ClusterIdentity
  isAdmin: boolean
  onSaved: (next: ClusterIdentity) => void
}) {
  const [draft, setDraft] = useState<IdentityDraft | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState(false)
  const id = useId()
  const start = useRef<HTMLButtonElement>(null)
  const submitting = useRef(false)
  const original = clusterIdentityDraft(current)
  const values = draft ?? original
  const changes = identityChanges(original, values)
  const errors = identityErrors(original, values)
  const dirty = Object.keys(changes).length > 0
  const ready = dirty && !Object.keys(errors).length && !busy
  const update = (key: IdentityKey, value: string) => {
    setDraft({ ...values, [key]: value })
    setFailed(false)
  }
  function close() {
    setDraft(null)
    setConfirm(false)
    setFailed(false)
    requestAnimationFrame(() => start.current?.focus())
  }
  async function save() {
    if (submitting.current || !ready || !isAdmin) return
    submitting.current = true
    setBusy(true)
    setFailed(false)
    try {
      const { error } = await dbClient().rpc('update_cluster_identity', {
        p_cluster_id: current.id,
        p_updates: changes
      })
      if (error) throw error
      onSaved({ ...current, ...changes })
      setSaved(true)
      close()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
      submitting.current = false
    }
  }
  const field = (
    key: IdentityKey,
    label: string,
    limit?: number,
    placeholder?: string
  ) => {
    const control = id + '-' + key
    const attrs = {
      id: control,
      value: values[key],
      disabled: busy,
      maxLength: limit,
      placeholder,
      'aria-invalid': !!errors[key],
      'aria-describedby': errors[key] ? control + '-error' : undefined
    }
    return (
      <div className="min-w-0">
        <label htmlFor={control} className={labelStyle}>
          {label}
        </label>
        {key === 'description' ? (
          <textarea
            {...attrs}
            rows={3}
            className={fieldStyle}
            onChange={(e) => update(key, e.currentTarget.value)}
          />
        ) : (
          <input
            {...attrs}
            className={fieldStyle}
            type={key.endsWith('_url') ? 'url' : 'text'}
            autoComplete="off"
            onChange={(e) => update(key, e.currentTarget.value)}
          />
        )}
        {errors[key] && (
          <p
            id={control + '-error'}
            className="mt-1 text-xs text-primary-wh40k"
          >
            {errors[key]}
          </p>
        )}
      </div>
    )
  }
  return (
    <div className="space-y-(--kit-gap)">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-bold text-primary-wh40k">
          Cluster identity
        </h2>
        {saved && (
          <span role="status" className="text-sm text-secondary-wh40k">
            Identity saved
          </span>
        )}
        {isAdmin && !draft && (
          <Button
            type="button"
            className={primaryStyle + ' gap-1.5'}
            ref={start}
            onClick={() => {
              setDraft(original)
              setSaved(false)
              requestAnimationFrame(() =>
                document.getElementById(id + '-display_name')?.focus()
              )
            }}
          >
            <Pencil aria-hidden className="size-4" />
            Edit identity
          </Button>
        )}
      </div>
      <div
        className={
          'grid min-w-0 items-start gap-(--kit-gap) ' +
          (draft ? 'xl:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]' : '')
        }
      >
        <Preview draft={values} code={current.cluster_code} editing={!!draft} />
        {!draft ? (
          <Contacts draft={values} />
        ) : (
          <Panel>
            <form
              method="post"
              noValidate
              className="min-w-0 space-y-3"
              onSubmit={(event) => {
                event.preventDefault()
                void save()
              }}
            >
              <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                {field('display_name', 'Display name', 100)}
                {field('short_name', 'Short name', 50)}
              </div>
              {field('tagline', 'Tagline', 255)}
              {field('description', 'Description')}
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-semibold text-primary-wh40k">
                  Cluster colors
                </legend>
                <div className="grid min-w-0 gap-2 sm:grid-cols-3">
                  {colors.map(({ key, label, sample }) => (
                    <div key={key} className="min-w-0">
                      <label
                        htmlFor={id + '-' + key}
                        className="block text-xs font-semibold text-secondary-wh40k"
                      >
                        {label}
                      </label>
                      <div className="mt-1 flex min-w-0 items-center gap-1.5">
                        <input
                          type="color"
                          value={isHex(draft[key]) ? draft[key] : sample}
                          disabled={busy}
                          className="size-11 shrink-0 cursor-pointer rounded-lg border border-(--card-border) bg-(--card-bg)"
                          aria-label={'Choose ' + label.toLowerCase()}
                          onChange={(e) => update(key, e.currentTarget.value)}
                        />
                        <input
                          id={id + '-' + key}
                          className={fieldStyle + ' mt-0! px-2! font-mono'}
                          maxLength={7}
                          disabled={busy}
                          placeholder={sample}
                          value={draft[key]}
                          spellCheck={false}
                          onChange={(e) => update(key, e.currentTarget.value)}
                          aria-invalid={!!errors[key]}
                          aria-describedby={
                            errors[key] ? id + '-' + key + '-error' : undefined
                          }
                        />
                      </div>
                      {errors[key] && (
                        <p
                          className="mt-1 text-xs text-primary-wh40k"
                          id={id + '-' + key + '-error'}
                        >
                          {errors[key]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </fieldset>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                {field('website_url', 'Website URL', undefined, 'https://…')}
                {field(
                  'discord_invite_url',
                  'Discord invite URL',
                  undefined,
                  'https://discord.gg/…'
                )}
              </div>
              {field('time_zone', 'Time zone', 50, 'UTC')}
              {failed && (
                <p
                  role="alert"
                  className="rounded-lg border-l-2 border-(--danger) bg-(--hover-bg) p-2 text-sm text-primary-wh40k"
                >
                  Couldn’t save the cluster identity. Your draft is still here.
                  Try again.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-(--card-border) pt-3">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 text-sm"
                  disabled={busy}
                  onClick={() => (dirty ? setConfirm(true) : close())}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!ready}
                  className={primaryStyle}
                >
                  {busy ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </form>
          </Panel>
        )}
      </div>
      {confirm && (
        <ModalShell
          titleId={id + '-discard'}
          size="sm"
          onClose={() => setConfirm(false)}
          contentClassName="bg-(--dropdown-bg-solid)!"
        >
          <h2 id={id + '-discard'} className="text-lg font-bold">
            Discard identity changes?
          </h2>
          <p className="text-sm text-secondary-wh40k">
            The saved cluster identity will stay as it is.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              onClick={() => setConfirm(false)}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="danger"
              className="min-h-11 text-sm"
              onClick={close}
            >
              Discard changes
            </Button>
          </div>
        </ModalShell>
      )}
    </div>
  )
}
