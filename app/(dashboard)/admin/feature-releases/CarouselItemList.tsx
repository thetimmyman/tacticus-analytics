'use client'

import {
  Eye,
  EyeOff,
  FilePlus2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2
} from 'lucide-react'
import { useState } from 'react'
import { Button, CopyableId, Input, Panel } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { announcementKinds } from '@/app/components/briefing/AnnouncementSlide'
import { BRIEFING_ANNOUNCEMENT_LIMIT } from '@/app/lib/briefing/announcement'
import {
  getCarouselTimeRemaining,
  publicationTime,
  type Publication,
  type PublicationStatus
} from './carousel-model'
import { PublicationChip } from './carousel-item-types'
import type { CarouselManagerState } from './useCarouselManager'

const statuses: PublicationStatus[] = [
  'On home',
  'Waiting',
  'Scheduled',
  'Hidden',
  'Expired'
]
const iconButton = 'size-11 min-h-11 shrink-0 px-0!'

export function useHomepageFilters() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  return { query, setQuery, status, setStatus }
}

function UpdateRow({
  row,
  state
}: {
  row: Publication
  state: CarouselManagerState
}) {
  const { item, status } = row
  const { icon: Icon, label } = announcementKinds[item.item_type]
  const Visibility = item.is_active ? EyeOff : Eye
  const action = item.is_active ? 'Hide' : 'Show'
  return (
    <li className="flex flex-wrap items-center gap-2 border-(--card-border) px-(--kit-pad) py-3 text-sm hover:bg-(--hover-bg)">
      <span className="hidden size-10 shrink-0 place-items-center rounded-lg border border-(--card-border) bg-(--bg-secondary) text-(--accent) md:grid">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-[1_1_18rem] space-y-1 wrap-anywhere">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secondary-wh40k">
          <PublicationChip row={row} />
          <span>{label}</span>
          <span>Priority {item.priority}</span>
        </div>
        <h3 className="font-semibold text-primary-wh40k sm:text-base">
          {item.title}
        </h3>
        {item.description && (
          <p className="line-clamp-2 text-sm text-secondary-wh40k">
            {item.description}
          </p>
        )}
        {item.item_type === 'promo' && item.promo_code && (
          <CopyableId
            value={item.promo_code}
            maxChars={item.promo_code.length}
            label="promo code"
            className="max-w-full rounded-lg border border-dashed border-(--card-border) pl-2 [&_button]:min-h-11 [&_button]:min-w-11 [&_code]:select-all"
          />
        )}
        {item.starts_at && status === 'Scheduled' && (
          <p className="text-xs text-secondary-wh40k">
            Starts {publicationTime(item.starts_at)}
          </p>
        )}
        {item.expires_at && (
          <p className="text-xs text-secondary-wh40k">
            {status === 'Expired' ? 'Ended ' : 'Ends '}
            {publicationTime(item.expires_at)}
            {status === 'On home' || status === 'Waiting'
              ? ' · ' +
                getCarouselTimeRemaining(item.expires_at, new Date(state.now))
              : ''}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="outline"
          className="min-h-11 gap-1.5 px-3! text-sm"
          aria-label={'Edit ' + item.title}
          onClick={() => state.start(item)}
        >
          <Pencil className="size-4" aria-hidden="true" />
          Edit
        </Button>
        {status !== 'Expired' && (
          <Button
            variant="ghost"
            className="min-h-11 gap-1.5 px-2! text-sm"
            aria-label={action + ' ' + item.title}
            onClick={() => state.request({ kind: 'visibility', item })}
          >
            <Visibility className="size-4" aria-hidden="true" />
            {action}
          </Button>
        )}
        <Button
          variant="ghost"
          className={iconButton}
          aria-label={'Delete ' + item.title}
          title="Delete"
          onClick={() => state.request({ kind: 'delete', item })}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </li>
  )
}

export function CarouselItemList({
  state,
  filters
}: {
  state: CarouselManagerState
  filters: ReturnType<typeof useHomepageFilters>
}) {
  const { rows, start, refresh } = state
  const { query, setQuery, status, setStatus } = filters
  const term = query.trim().toLowerCase()
  const matches = rows.filter(
    (row) =>
      (!status || row.status === status) &&
      (!term ||
        [
          row.item.title,
          row.item.description,
          row.item.item_type === 'promo' ? row.item.promo_code : null
        ].some((field) => field?.toLowerCase().includes(term)))
  )
  const total = (key: PublicationStatus) =>
    rows.filter((row) => row.status === key).length
  const visible = total('On home')
  return (
    <Panel flush>
      <div className="space-y-(--kit-gap) p-(--kit-pad)">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">Homepage updates</h2>
            <p className="text-xs text-secondary-wh40k">Member briefing</p>
          </div>
          <Button
            variant="ghost"
            className={iconButton}
            onClick={refresh}
            aria-label="Refresh updates"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
          </Button>
          <Button
            className="min-h-11 gap-1.5 px-3! text-sm"
            onClick={() => start(null)}
          >
            <Plus className="size-4" aria-hidden="true" />
            New update
          </Button>
        </div>
        {!!rows.length && (
          <>
            <div className="grid grid-cols-3 items-center gap-x-1 gap-y-2 rounded-lg text-center sm:flex sm:gap-x-4 sm:text-left border border-(--card-border) bg-(--bg-secondary) px-3 py-2 text-xs tabular-nums text-secondary-wh40k">
              <div
                className="col-span-3 flex min-w-28 flex-[1_1_8rem] gap-1 sm:max-w-48"
                aria-hidden="true"
              >
                {Array.from({ length: BRIEFING_ANNOUNCEMENT_LIMIT }, (_, i) => (
                  <span
                    key={i}
                    className={
                      'h-2 flex-1 rounded-sm ' +
                      (i < visible ? 'bg-(--accent)' : 'bg-(--card-border)')
                    }
                  />
                ))}
              </div>
              <span>
                <strong className="text-primary-wh40k">
                  {visible}/{BRIEFING_ANNOUNCEMENT_LIMIT}
                </strong>{' '}
                on home
              </span>
              <span>
                <strong className="text-primary-wh40k">
                  {total('Waiting')}
                </strong>{' '}
                waiting
              </span>
              <span>
                <strong className="text-primary-wh40k">
                  {total('Scheduled')}
                </strong>{' '}
                scheduled
              </span>
            </div>
            <FilterBar
              inlineSearch
              search={
                <div className="relative min-w-0 flex-[2_1_10rem]">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                  />
                  <Input
                    type="search"
                    autoComplete="off"
                    aria-label="Search updates"
                    placeholder="Search updates"
                    className="min-h-11 pl-9! text-base placeholder:opacity-100! sm:text-sm"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              }
              primaryFilters={
                <select
                  aria-label="Publication status"
                  className="min-h-11 min-w-0 flex-[1_1_9.5rem] rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base text-primary-wh40k sm:text-sm"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {statuses.map((key) => (
                    <option key={key} value={key}>
                      {key} ({total(key)})
                    </option>
                  ))}
                </select>
              }
              activeCount={Number(!!query) + Number(!!status)}
              onReset={() => {
                setQuery('')
                setStatus('')
              }}
              resultCount={
                term || status
                  ? matches.length + ' of ' + rows.length + ' updates'
                  : undefined
              }
            />
          </>
        )}
      </div>
      {!rows.length ? (
        <div className="flex items-center gap-3 border-t border-(--card-border) p-(--kit-pad)">
          <FilePlus2
            aria-hidden="true"
            className="size-7 shrink-0 text-(--accent)"
          />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">No homepage updates yet</p>
            <p className="mt-1 text-secondary-wh40k">
              Create an announcement, event, news post or promo code. Preview it
              before it appears in member briefings.
            </p>
          </div>
        </div>
      ) : !matches.length ? (
        <p role="status" className="p-(--kit-pad) text-sm">
          No updates match these filters.
        </p>
      ) : (
        <ul className="divide-y divide-(--card-border) border-t border-(--card-border)">
          {matches.map((row) => (
            <UpdateRow row={row} key={row.item.id} state={state} />
          ))}
        </ul>
      )}
    </Panel>
  )
}
