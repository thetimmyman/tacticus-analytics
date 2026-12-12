'use client'

import { useId, useState } from 'react'
import {
  RadixDropdownMenu,
  RadixDropdownMenuTrigger,
  RadixDropdownMenuContent,
  RadixDropdownMenuItem,
  RadixDropdownMenuCheckboxItem,
  RadixDropdownMenuSeparator,
  RadixDialog,
  RadixDialogTrigger,
  RadixDialogContent,
  RadixDialogTitle,
  RadixDialogDescription
} from '@tacticus/ui-kit'
import { Copy, ChevronDown, RefreshCw, Send } from 'lucide-react'
import type {
  AvailabilityFilter,
  useAvailabilityExport
} from './useAvailabilityExport'

type ExportTools = ReturnType<typeof useAvailabilityExport>
const choices = [
  { id: 'full', name: 'Full Details' },
  { id: 'capped', name: 'Players at cap' },
  { id: 'bombs', name: 'Bombs available' }
] as const
const button =
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm font-medium hover:bg-(--hover-bg) disabled:opacity-60 sm:px-3'
const item =
  'no-transition min-h-11 gap-2 rounded-md focus:bg-(--hover-bg)! focus:text-primary-wh40k! hover:text-primary-wh40k!'

interface Props {
  titleId: string
  guild: string
  season: string
  loading: boolean
  count: number
  syncing: boolean
  syncGuildData: () => Promise<void>
  tools: ExportTools
}

export function AvailabilityHeader({
  titleId,
  guild,
  season,
  loading,
  count,
  syncing,
  syncGuildData,
  tools
}: Props) {
  const [mentions, toggle] = useState(false)
  const [manualCopy, setManualCopy] = useState('')
  const { prepare, exportToDiscord, exporting } = tools
  const disabled = loading || syncing || exporting || !count
  async function copy(type: AvailabilityFilter) {
    const { content } = prepare(type, mentions)
    const done = await exportToDiscord(false, content)
    setManualCopy(done ? '' : content)
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold">
            Guild Raid Availability
          </h2>
          <p className="text-xs text-secondary-wh40k">
            {guild} · Season {season}
          </p>
        </div>
        <div className="grid min-w-0 basis-full grid-cols-[1fr_1.1fr_1fr] gap-1.5 sm:flex sm:basis-auto">
          <RadixDropdownMenu modal={false}>
            <RadixDropdownMenuTrigger asChild>
              <button type="button" className={button} disabled={disabled}>
                <Copy className="size-4 max-[359px]:hidden" aria-hidden />
                Copy
                <ChevronDown size={14} aria-hidden />
              </button>
            </RadixDropdownMenuTrigger>
            <RadixDropdownMenuContent
              aria-labelledby={undefined}
              aria-label="Copy availability"
              align="start"
              collisionPadding={12}
              className="w-60 max-w-[calc(100vw_-_24px)] overflow-y-auto max-h-(--radix-dropdown-menu-content-available-height)"
            >
              {choices.map((choice) => (
                <RadixDropdownMenuItem
                  className={item}
                  key={choice.id}
                  onSelect={() => {
                    void copy(choice.id)
                  }}
                >
                  {choice.name}
                </RadixDropdownMenuItem>
              ))}
              <RadixDropdownMenuSeparator />
              <RadixDropdownMenuCheckboxItem
                checked={mentions}
                onCheckedChange={(v) => toggle(!!v)}
                onSelect={(e) => e.preventDefault()}
                className={
                  item +
                  ' [&>span:first-child]:rounded-sm [&>span:first-child]:border [&>span:first-child]:border-current'
                }
              >
                Mention linked players in short lists
              </RadixDropdownMenuCheckboxItem>
            </RadixDropdownMenuContent>
          </RadixDropdownMenu>
          <DiscordReview
            guild={guild}
            season={season}
            tools={tools}
            disabled={disabled}
          />
          <button
            type="button"
            disabled={loading || syncing}
            aria-label={syncing ? 'Syncing guild data' : 'Sync guild data'}
            onClick={() => void syncGuildData()}
            className={button}
          >
            <RefreshCw
              className={
                'size-4 max-[359px]:hidden ' +
                (syncing ? 'motion-safe:animate-spin' : '')
              }
              aria-hidden
            />
            {syncing ? 'Syncing' : 'Sync'}
          </button>
        </div>
      </div>
      {manualCopy && (
        <div>
          <label className="block text-sm font-medium">
            Copy manually
            <textarea
              aria-label="Copy manually"
              value={manualCopy}
              readOnly
              onFocus={(e) => e.target.select()}
              className="mt-1 block w-full rounded-lg border border-(--card-border) bg-(--input-bg) p-2 text-sm text-(--input-text)"
              rows={5}
            />
          </label>
          <button
            type="button"
            className={button}
            onClick={() => {
              tools.clearExport()
              setManualCopy('')
            }}
          >
            Done
          </button>
        </div>
      )}
    </>
  )
}

function DiscordReview({
  tools,
  disabled,
  guild,
  season
}: {
  tools: ExportTools
  disabled: boolean
  guild: string
  season: string
}) {
  const id = useId()
  const { exporting, exportStatus, prepare, exportToDiscord, clearExport } =
    tools
  const [review, setReview] = useState<{
    filter: AvailabilityFilter
    mentions: boolean
    content: string
    preview: string
  } | null>(null)
  function select(filter: AvailabilityFilter, mentions = false) {
    clearExport()
    setReview({ filter, mentions, ...prepare(filter, mentions) })
  }
  function close() {
    if (!exporting) {
      setReview(null)
      clearExport()
    }
  }
  return (
    <RadixDialog
      open={!!review}
      onOpenChange={(open) => (open ? select('full') : close())}
    >
      <RadixDialogTrigger asChild>
        <button type="button" disabled={disabled} className={button}>
          <Send className="size-4 max-[359px]:hidden" aria-hidden />
          Discord
        </button>
      </RadixDialogTrigger>
      {review && (
        <RadixDialogContent className="min-w-0 gap-3">
          <RadixDialogTitle className="pr-10">
            Review Discord post
          </RadixDialogTitle>
          <RadixDialogDescription className="text-sm text-secondary-wh40k">
            Send this Season {season} availability report to the Discord channel
            configured for {guild}. Player search only affects the list on this
            page.
          </RadixDialogDescription>
          <div className="min-w-0">
            <label className="text-sm font-semibold" htmlFor={id}>
              Report
            </label>
            <select
              id={id}
              disabled={exporting}
              className="mt-1 h-11 w-full rounded-lg border border-(--card-border) bg-(--input-bg) px-3 text-base text-(--input-text) sm:text-sm"
              value={review.filter}
              onChange={(e) => select(e.target.value as AvailabilityFilter)}
            >
              {choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.name}
                </option>
              ))}
            </select>
            {review.filter !== 'full' && (
              <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={review.mentions}
                  disabled={exporting}
                  className="size-5 accent-(--primary)"
                  onChange={(e) => select(review.filter, e.target.checked)}
                />
                Mention linked players
              </label>
            )}
          </div>
          <pre
            aria-label="Message preview"
            tabIndex={0}
            className="max-h-[min(30dvh,18rem)] min-h-14 min-w-0 overflow-auto rounded-lg border border-(--card-border) bg-(--bg-secondary) p-2 text-xs leading-relaxed wrap-anywhere whitespace-pre-wrap"
          >
            {review.preview}
          </pre>
          {review.mentions && (
            <p className="text-sm font-medium">
              Linked players in this list may receive a notification.
            </p>
          )}
          {exportStatus.type === 'error' && (
            <p role="alert" className="text-sm wrap-anywhere">
              {exportStatus.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={close}
              className={button}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={exporting}
              className="min-h-11 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 text-sm font-semibold text-on-cta-wh40k hover:filter-none"
              onClick={async () => {
                if (await exportToDiscord(true, review.content)) setReview(null)
              }}
            >
              {exporting ? 'Posting…' : 'Post to Discord'}
            </button>
          </div>
        </RadixDialogContent>
      )}
    </RadixDialog>
  )
}
