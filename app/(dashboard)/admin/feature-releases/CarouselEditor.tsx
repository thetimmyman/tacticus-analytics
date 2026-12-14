'use client'

import { useId, useRef, useEffect } from 'react'
import {
  ArrowLeft,
  Eye,
  CalendarClock,
  CheckSquare,
  Square
} from 'lucide-react'
import { Button, Input, Panel } from '@tacticus/ui-kit'
import {
  ANNOUNCEMENT_TYPES,
  toAnnouncement,
  type AnnouncementType
} from '@/app/lib/briefing/announcement'
import {
  AnnouncementSlide,
  noticeSurface,
  announcementKinds
} from '@/app/components/briefing/AnnouncementSlide'
import {
  publicationTime,
  publicationList,
  type Draft,
  type CarouselItem
} from './carousel-model'
import type { CarouselManagerState } from './useCarouselManager'
import { PublicationChip } from './carousel-item-types'

const label = 'block min-w-0 space-y-1 text-sm font-medium text-primary-wh40k'
const input = 'min-h-11 min-w-0 text-base placeholder:opacity-100! sm:text-sm'
const field =
  'min-h-11 min-w-0 w-full rounded-lg border border-(--card-border) bg-(--input-bg) py-2 pl-3 text-base text-primary-wh40k sm:text-sm'

function CurrentUpdate({ item }: { item: CarouselItem }) {
  return (
    <div className="space-y-1 border-l-2 border-(--accent) pl-3 text-sm wrap-anywhere">
      <strong className="block">{item.title}</strong>
      {item.description && <p>{item.description}</p>}
      <p className="text-xs text-secondary-wh40k">
        {announcementKinds[item.item_type].label} · Priority {item.priority} ·{' '}
        {item.is_active ? 'Enabled' : 'Hidden'}
      </p>
      {item.promo_code && <code>{item.promo_code}</code>}
      {item.link_url && <p>{item.link_url}</p>}
      {item.starts_at && <p>Starts {publicationTime(item.starts_at)}</p>}
      {item.expires_at && <p>Ends {publicationTime(item.expires_at)}</p>}
    </div>
  )
}

function RevisionCheck({ state }: { state: CarouselManagerState }) {
  const { conflict, current, duplicate, keepDraft, request, cancelEdit } = state
  if (!conflict && !duplicate) return null
  const latest = duplicate ?? current
  return (
    <Panel
      variant="raised"
      title={
        duplicate
          ? 'A matching update exists'
          : latest
            ? 'Latest version'
            : 'Update removed'
      }
    >
      <div className="space-y-3">
        {latest && <CurrentUpdate item={latest} />}
        <p className="text-sm">
          Your changes are still in the editor.{' '}
          {duplicate
            ? 'Check the matching post before starting another update.'
            : 'Keep them as a separate hidden draft or discard your edits.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {duplicate ? (
            <Button
              variant="outline"
              className="min-h-11 text-sm"
              onClick={cancelEdit}
            >
              Return to list
            </Button>
          ) : (
            <>
              <Button className="min-h-11 text-sm" onClick={keepDraft}>
                Keep as new draft
              </Button>
              {current && (
                <Button
                  variant="outline"
                  className="min-h-11 text-sm"
                  onClick={() => request({ kind: 'reload' })}
                >
                  Load latest
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Panel>
  )
}

function Preview({
  state,
  draft
}: {
  state: CarouselManagerState
  draft: Draft
}) {
  const { editing, prepared, now, rows } = state
  if (!editing) return null
  const original = editing.original
  const ready = prepared?.data
    ? {
        id: original?.id ?? 'preview',
        created_at: original?.created_at ?? new Date(now).toISOString(),
        updated_at: original?.updated_at ?? null,
        ...prepared.data
      }
    : null
  const preview = toAnnouncement(
    ready ?? {
      id: 'preview',
      created_at: null,
      starts_at: null,
      expires_at: null,
      item_type: draft.item_type,
      title: draft.title.trim(),
      description: draft.description.trim(),
      promo_code: draft.promo_code,
      link_url: draft.link_url
    }
  )
  const placement =
    ready && state.ready
      ? publicationList(
          [
            ...rows
              .map((entry) => entry.item)
              .filter((row) => row.id !== ready.id),
            ready
          ],
          now
        ).find((entry) => entry.item.id === ready.id)
      : null
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <Eye className="size-4" aria-hidden="true" />
          Member preview
        </span>
      }
      meta="Links stay closed while you edit."
    >
      <div className="space-y-3">
        {preview.title ? (
          <div className={noticeSurface + ' @container/bulletin'}>
            <AnnouncementSlide item={preview} preview />
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-(--card-border) p-4 text-sm text-secondary-wh40k">
            Add a headline to preview the briefing.
          </p>
        )}
        {placement && (
          <div className="space-y-1 text-sm wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-secondary-wh40k">If saved now</span>
              <PublicationChip row={placement} />
            </div>
            {placement.status === 'Waiting' && (
              <p>Ten updates have priority. This one will wait for a place.</p>
            )}
            {placement.status === 'Scheduled' && ready?.starts_at && (
              <p>Starts {publicationTime(ready.starts_at)}</p>
            )}
            {ready?.expires_at && (
              <p>Ends {publicationTime(ready.expires_at)}</p>
            )}
          </div>
        )}
        {preview.href && (
          <p className="text-xs wrap-anywhere text-secondary-wh40k">
            {preview.external ? 'External destination' : 'Destination'} ·{' '}
            {preview.href}
          </p>
        )}
      </div>
    </Panel>
  )
}

export function CarouselEditor({ state }: { state: CarouselManagerState }) {
  const form = useRef<HTMLFormElement>(null)
  const id = useId()
  const { editing, change, notice, saving, reviewDraft, cancelEdit } = state
  const heading = useRef<HTMLHeadingElement>(null)
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current) return
    opened.current = true
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView?.({ block: 'center' })
  }, [])
  useEffect(() => {
    if (!notice?.field) return
    const target = form.current?.elements.namedItem(notice.field)
    if (target instanceof HTMLElement) {
      target.focus()
      target.scrollIntoView?.({ block: 'center' })
    }
  }, [notice])
  if (!editing) return null
  const { draft, original } = editing
  function props(name: keyof Draft) {
    return {
      id: id + name,
      name,
      'aria-invalid': notice?.field === name ? true : undefined,
      'aria-describedby': notice?.field === name ? id + 'error' : undefined
    }
  }
  function hint(name: keyof Draft) {
    return notice?.field === name ? (
      <p
        role="alert"
        id={id + 'error'}
        className="rounded-md border-l-2 border-(--warning) bg-(--bg-secondary) px-2 py-1.5 text-sm font-medium"
      >
        {notice.message}
      </p>
    ) : null
  }
  const timezone =
    Intl.DateTimeFormat()
      .resolvedOptions()
      .timeZone.split('/')
      .pop()
      ?.replaceAll('_', ' ') ?? 'your time zone'
  return (
    <div className="space-y-(--kit-gap)">
      <RevisionCheck state={state} />
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault()
          reviewDraft()
        }}
        noValidate
      >
        <div className="mb-(--kit-gap) flex flex-wrap items-center justify-between gap-2">
          <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold">
            {original ? 'Edit update' : 'New update'}
          </h3>
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={cancelEdit}
            className="min-h-11 gap-1 px-2! text-sm"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Cancel edit
          </Button>
        </div>
        <div className="grid items-start gap-(--kit-gap) xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-(--kit-gap)">
            <Panel>
              <fieldset className="grid min-w-0 gap-3" disabled={saving}>
                <legend className="sr-only">Message details</legend>
                <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
                  <div className={label}>
                    <label htmlFor={id + 'title'}>Headline</label>
                    <Input
                      {...props('title')}
                      value={draft.title}
                      onChange={(e) => change({ title: e.target.value })}
                      className={input}
                      required
                    />
                    {hint('title')}
                  </div>
                  <div className={label}>
                    <label htmlFor={id + 'item_type'}>Update type</label>
                    <select
                      {...props('item_type')}
                      className={field}
                      value={draft.item_type}
                      onChange={(e) =>
                        change({
                          item_type: e.target.value as AnnouncementType
                        })
                      }
                    >
                      {ANNOUNCEMENT_TYPES.map((value) => (
                        <option key={value} value={value}>
                          {announcementKinds[value].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {draft.item_type === 'promo' && (
                  <div className={label}>
                    <label htmlFor={id + 'promo_code'}>Promo code</label>
                    <Input
                      {...props('promo_code')}
                      autoComplete="off"
                      spellCheck={false}
                      value={draft.promo_code}
                      onChange={(e) => change({ promo_code: e.target.value })}
                      className={input + ' font-mono'}
                      required
                    />
                    {hint('promo_code')}
                  </div>
                )}
                <div className={label}>
                  <label htmlFor={id + 'description'}>Message</label>
                  <textarea
                    {...props('description')}
                    className={field + ' min-h-20 resize-y pr-3'}
                    rows={3}
                    value={draft.description}
                    onChange={(e) => change({ description: e.target.value })}
                  />
                </div>
                <div className={label}>
                  <label htmlFor={id + 'link_url'}>Destination</label>
                  <Input
                    {...props('link_url')}
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Optional path or web address"
                    value={draft.link_url}
                    onChange={(e) => change({ link_url: e.target.value })}
                    className={input}
                  />
                  {hint('link_url')}
                </div>
              </fieldset>
            </Panel>
            <Panel
              title={
                <span className="flex items-center gap-2">
                  <CalendarClock className="size-4" aria-hidden="true" />
                  Schedule
                </span>
              }
              headingLevel={4}
              meta={
                'Times in ' +
                timezone +
                '. Leave dates blank for no time limit.'
              }
            >
              <fieldset
                className="grid min-w-0 gap-3 sm:grid-cols-2"
                disabled={saving}
              >
                <legend className="sr-only">Publication window</legend>
                {(['starts_at', 'expires_at'] as const).map((name) => (
                  <div key={name} className={label}>
                    <label htmlFor={id + name}>
                      {name === 'starts_at' ? 'Starts' : 'Ends'}
                    </label>
                    <Input
                      {...props(name)}
                      type="datetime-local"
                      className={input + ' max-w-full px-2!'}
                      value={draft[name]}
                      onChange={(e) => change({ [name]: e.target.value })}
                    />
                    {hint(name)}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:col-span-2">
                  <label
                    className="flex min-h-11 flex-1 cursor-pointer items-center text-sm font-medium"
                    htmlFor={id + 'is_active'}
                  >
                    <span className="relative grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg) focus-within:ring-2 focus-within:ring-(--accent)">
                      <input
                        {...props('is_active')}
                        type="checkbox"
                        checked={draft.is_active}
                        className="absolute inset-0 size-11 cursor-pointer opacity-0"
                        onChange={(e) =>
                          change({ is_active: e.target.checked })
                        }
                      />
                      {draft.is_active ? (
                        <CheckSquare
                          className="pointer-events-none size-5 text-(--accent)"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          className="pointer-events-none size-5 text-secondary-wh40k"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    Show on homepage
                  </label>
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <label htmlFor={id + 'priority'}>Priority</label>
                    <Input
                      {...props('priority')}
                      type="number"
                      step="1"
                      value={draft.priority}
                      onChange={(e) => change({ priority: e.target.value })}
                      className={input + ' w-24! text-right tabular-nums'}
                    />
                  </div>
                </div>
                <div className="empty:hidden sm:col-span-2">
                  {hint('priority')}
                </div>
                <p className="text-xs text-secondary-wh40k sm:col-span-2">
                  Higher numbers come first. For equal priority, newer updates
                  appear first.
                </p>
              </fieldset>
            </Panel>
          </div>
          <div className="min-w-0 space-y-(--kit-gap) xl:sticky xl:top-16">
            <Preview state={state} draft={draft} />

            <Button
              type="submit"
              disabled={
                saving || !state.ready || state.conflict || !!state.duplicate
              }
              className="min-h-11 w-full gap-2 text-sm"
            >
              Review changes
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}
