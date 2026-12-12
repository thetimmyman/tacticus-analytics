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
import { pagesFor, raidPages, withNames, type RecapPage } from './pages'
import { bossBoard } from './raid-boards'
import { useGuildStyle } from './useGuildStyle'
import { GuildStyleControls, type Overrides } from './GuildStyleControls'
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
  if (page.kind === 'overall')
    return page.sets[0]!.level + '–' + page.sets.at(-1)!.level
  return page.stages.map((s) => s.level).join(' · ')
}

interface PreviewProps {
  guildCode: string
  board: Board
  raid?: { season: string; data: RaidReport }
}

type View = 'standings' | 'loops' | 'bosses' | 'single'
const choices = {
  standings: 'Season',
  loops: 'Loops',
  bosses: 'Bosses',
  single: 'Single boss'
} as const
const selector =
  'max-w-full min-h-11 min-w-0 rounded-md border border-(--card-border) bg-(--dropdown-bg-solid) pl-2 pr-8 py-1.5 text-sm'

export function RecapPreview(props: PreviewProps) {
  return <Preview key={props.guildCode + '|' + props.raid?.season} {...props} />
}

function Preview({ board, guildCode, raid }: PreviewProps) {
  const { labelFor, isLoading } = useMemberLabels()
  const { style, loading } = useGuildStyle(guildCode)
  const [overrides, change] = useState<Overrides>({})
  const appearance = useMemo(
    () => ({ ...style, ...overrides }),
    [style, overrides]
  )
  const [hidden, setHidden] = useState(false)
  const [view, setView] = useState<View>('standings')
  const [part, setPart] = useState(0)
  const [loop, setLoop] = useState<number>()
  const [target, setTarget] = useState('')
  const data = raid?.data
  const bosses = data?.bosses
  const boss =
    bosses?.find((b) => b.key === target) ??
    bosses?.find((b) => !b.id) ??
    bosses?.[0]
  const periods = view === 'single' ? boss?.loops : data?.loops
  const selected = periods?.find((pass) => pass.number === loop)?.number
  const roster = view === 'standings' || view === 'single'
  const pages = useMemo(() => {
    if (raid && (view === 'loops' || view === 'bosses'))
      return raidPages(board, raid.data, view, selected)
    const report =
      view === 'single' && raid && boss
        ? bossBoard(board.guild, raid.season, boss, selected)
        : board
    return pagesFor(withNames(report, hidden, labelFor))
  }, [board, raid, view, hidden, labelFor, selected, boss])
  if (loading) return <p role="status">Preparing guild style…</p>
  if (isLoading && !hidden && roster)
    return <p role="status">Preparing member names…</p>
  const page = pages[part]
  const views: View[] = ['standings']
  if (data?.loops.length) views.push('loops')
  if (data?.sets.length) views.push('bosses', 'single')
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {views.length > 1 ? (
          <div
            role="group"
            aria-label="Report"
            className="grid w-full grid-cols-2 gap-1 sm:flex sm:w-auto sm:flex-wrap"
          >
            {views.map((key) => (
              <Button
                type="button"
                key={key}
                className="min-h-11 grow px-1.5! whitespace-nowrap sm:grow-0 sm:px-3!"
                size="sm"
                variant={view === key ? 'default' : 'outline'}
                aria-pressed={view === key}
                onClick={() => {
                  if (key !== view) {
                    setView(key)
                    setLoop(undefined)
                    setPart(0)
                  }
                }}
              >
                {choices[key]}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm font-semibold">
            {board.title} · {board.period}
          </p>
        )}
        {roster && (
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
        {view === 'single' && boss && bosses && (
          <select
            className={selector + ' grow sm:max-w-[60%]'}
            aria-label="Raid boss"
            value={boss.key}
            onChange={(e) => {
              setTarget(e.target.value)
              setLoop(undefined)
              setPart(0)
            }}
          >
            {bosses.map((b) => (
              <option key={b.key} value={b.key}>
                {b.level}
                {b.id ? ' · Side ' + b.id : ''} · {b.name}
              </option>
            ))}
          </select>
        )}
        {(view === 'single' || view === 'bosses') && (
          <select
            className={selector}
            aria-label={view === 'single' ? 'Boss period' : 'Boss loop'}
            value={selected ?? ''}
            onChange={(e) => {
              setLoop(Number(e.target.value) || undefined)
              setPart(0)
            }}
          >
            <option value="">Overall season</option>
            {periods?.map((pass) => (
              <option key={pass.number} value={pass.number}>
                Loop {pass.number}
                {pass.complete ? '' : ' · Partial'}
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
        <GuildStyleControls style={appearance} change={change} />
      </div>
      {page ? (
        <ExportPage
          key={[view, selected, hidden, part, boss?.key].join('-')}
          page={page}
          part={part + 1}
          style={appearance}
        />
      ) : (
        <p role="status">No records for this selection.</p>
      )}
    </>
  )
}
interface Props {
  build: (guildLabel: string) => Board
  guildCode: string
  disabled?: boolean
}

function SelectedBoard({ build, guildCode }: Props) {
  const guild = useGuildDisplayLabel(guildCode)
  const board = useMemo(() => build(guild), [guild, build])
  return <RecapPreview guildCode={guildCode} board={board} />
}

export function SeasonRecap(props: Props) {
  return (
    <RecapDialog disabled={props.disabled}>
      <SelectedBoard {...props} />
    </RecapDialog>
  )
}
