'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Share2 } from 'lucide-react'
import {
  Button,
  RadixDialog,
  RadixDialogContent,
  RadixDialogDescription,
  RadixDialogTitle,
  RadixDialogTrigger
} from '@tacticus/ui-kit'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'
import { ExportPage } from './ExportPage'
import {
  featuredLoop,
  pagesFor,
  raidPages,
  withNames,
  type RecapPage
} from './pages'
import type { Board } from './board'
import type { RaidReport } from './raid'

export function RecapDialog({
  children,
  disabled
}: {
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <RadixDialog>
      <RadixDialogTrigger asChild>
        <Button
          variant="outline"
          type="button"
          disabled={disabled}
          className="min-h-11 gap-1.5 whitespace-nowrap px-3 text-sm"
        >
          <Share2 size={16} aria-hidden />
          Share recap
        </Button>
      </RadixDialogTrigger>
      <RadixDialogContent
        style={{
          display: 'flex',
          maxWidth: 'min(94vw, 800px)',
          maxHeight: '94dvh',
          padding: 'clamp(12px, 2vw, 20px)',
          gap: '12px'
        }}
        className="flex-col overflow-y-auto overscroll-contain rounded-lg text-primary-wh40k"
      >
        <RadixDialogTitle className="pr-8">Share recap</RadixDialogTitle>
        <RadixDialogDescription className="sr-only">
          Preview the selected data and copy it to paste into Discord.
        </RadixDialogDescription>
        {children}
      </RadixDialogContent>
    </RadixDialog>
  )
}

function pageLabel(page: RecapPage) {
  if (page.kind === 'standings')
    return (
      'Members ' +
      (page.offset + 1) +
      '–' +
      (page.offset + page.board.rows.length)
    )
  if (page.kind === 'loops')
    return (
      'Loops ' +
      page.raid.loops[page.indices[0]!]!.number +
      '–' +
      page.raid.loops[page.indices.at(-1)!]!.number
    )
  return page.stages.map((s) => s.level).join(' · ')
}

export function RecapPreview({
  board,
  raid
}: {
  board: Board
  raid?: RaidReport
}) {
  const { labelFor, isLoading } = useMemberLabels()
  const [hidden, setHidden] = useState(false)
  const [view, setView] = useState<RecapPage['kind']>('standings')
  const [part, setPart] = useState(0)
  const [loopNumber, setLoopNumber] = useState(
    raid && featuredLoop(raid)?.number
  )
  const pages = useMemo(
    () =>
      view === 'standings' || !raid
        ? pagesFor(withNames(board, hidden, labelFor))
        : raidPages(board, raid, view, loopNumber),
    [board, raid, view, hidden, labelFor, loopNumber]
  )
  if (isLoading && !hidden && view === 'standings')
    return <p role="status">Preparing member names…</p>
  const page = pages[part]
  const selector =
    'min-h-11 min-w-0 max-w-full rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 py-1.5 text-sm'
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {raid?.loops.length ? (
          <div
            role="group"
            aria-label="Report"
            className="flex max-w-full flex-wrap gap-1"
          >
            {(['standings', 'loops', 'bosses'] as const).map((key) => (
              <Button
                type="button"
                key={key}
                className="min-h-11"
                size="sm"
                variant={view === key ? 'default' : 'outline'}
                aria-pressed={view === key}
                onClick={() => {
                  setView(key)
                  setPart(0)
                }}
              >
                {{ standings: 'Season', loops: 'Loops', bosses: 'Bosses' }[key]}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm font-semibold">
            {board.title} · {board.period}
          </p>
        )}
        {view === 'standings' && (
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 py-1 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-(--accent)"
              checked={hidden}
              onChange={(e) => setHidden(e.target.checked)}
            />
            Hide names
          </label>
        )}
        {view === 'bosses' && raid && (
          <select
            className={selector}
            aria-label="Boss loop"
            value={loopNumber}
            onChange={(e) => {
              setLoopNumber(Number(e.target.value))
              setPart(0)
            }}
          >
            {raid.loops.map((loop) => (
              <option key={loop.number} value={loop.number}>
                Loop {loop.number}
                {loop.complete ? '' : ' · Partial'}
              </option>
            ))}
          </select>
        )}
        {pages.length > 1 && (
          <select
            className={selector}
            aria-label="Image page"
            value={part}
            onChange={(e) => setPart(Number(e.target.value))}
          >
            {pages.map((item, i) => (
              <option key={pageLabel(item)} value={i}>
                {pageLabel(item)}
              </option>
            ))}
          </select>
        )}
      </div>
      {page ? (
        <ExportPage
          key={[view, loopNumber, hidden, part].join('-')}
          page={page}
          part={part + 1}
        />
      ) : (
        <p role="status">No records for this selection.</p>
      )}
    </>
  )
}

interface Props {
  build: (guildLabel: string) => Board
  guildCode?: string
  disabled?: boolean
}

function SelectedBoard({ build, guildCode }: Props) {
  const guild = useGuildDisplayLabel(guildCode)
  const board = useMemo(() => build(guild), [guild, build])
  return <RecapPreview board={board} />
}

export function SeasonRecap(props: Props) {
  return (
    <RecapDialog disabled={props.disabled}>
      <SelectedBoard {...props} />
    </RecapDialog>
  )
}
