'use client'

import Image from 'next/image'
import { useEffect, useId, useState } from 'react'
import { ArrowUp, ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import { Button, Panel } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { boardDisplayName } from '@/app/lib/war/war-naming'
import {
  boardsForSpawn,
  boardThumbnailUrl,
  type GuildWarMapPoolEntry
} from '../_data/guild-war-map'

type Board = GuildWarMapPoolEntry
function Art({ board, large = false }: { board: Board; large?: boolean }) {
  const url = boardThumbnailUrl(board.boardId)
  const [failed, reject] = useState(false)
  return url && !failed ? (
    <Image
      src={url}
      alt={large ? boardDisplayName(board.boardId) + ' terrain' : ''}
      width={512}
      height={512}
      onError={() => reject(true)}
      className={
        large
          ? 'mx-auto aspect-square max-h-[max(12rem,calc(100dvh_-_13rem))] w-full object-contain'
          : 'aspect-square w-full object-cover'
      }
    />
  ) : (
    <span className="flex aspect-square w-full flex-col items-center justify-center gap-1 bg-(--bg-secondary) text-center text-xs text-secondary-wh40k">
      <ImageOff aria-hidden="true" className="size-5" />
      No preview
    </span>
  )
}

const spawnLabel = ({ spawnPointsSet }: Board) =>
  spawnPointsSet == null ? 'No spawn set' : 'Spawn set ' + spawnPointsSet

function Preview({
  boards,
  start,
  close
}: {
  boards: Board[]
  start: number
  close: () => void
}) {
  const title = useId()
  const [position, setPosition] = useState(start)
  function move(step: number) {
    setPosition((i) => (i + step + boards.length) % boards.length)
  }
  useEffect(() => {
    function browse(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey
      )
        return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const amount = event.key === 'ArrowLeft' ? -1 : 1
        setPosition((i) => (i + amount + boards.length) % boards.length)
      }
    }
    window.addEventListener('keydown', browse)
    return () => window.removeEventListener('keydown', browse)
  }, [boards.length])
  const board = boards[position]
  if (!board) return null
  return (
    <ModalShell
      titleId={title}
      onClose={close}
      closeLabel="Close board"
      size="lg"
      contentClassName="space-y-2!"
    >
      <div aria-live="polite" aria-atomic="true">
        <h2 id={title} className="text-lg font-bold wrap-anywhere">
          {boardDisplayName(board.boardId)}
        </h2>
        <p className="text-sm text-secondary-wh40k">
          {spawnLabel(board)} · {position + 1} of {boards.length}
        </p>
      </div>
      <Art board={board} key={board.boardId} large />
      {boards.length > 1 && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => move(-1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => move(1)}
          >
            Next
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </ModalShell>
  )
}
export function BoardPool({
  boards,
  layoutId,
  poolId
}: {
  boards: Board[]
  layoutId: string
  poolId: string
}) {
  const [spawn, filter] = useState('all')
  const sets = [
    ...new Set(
      boards.flatMap((board) =>
        board.spawnPointsSet == null ? [] : [board.spawnPointsSet]
      )
    )
  ].sort((a, b) => a - b)
  const selected = sets.some((s) => String(s) === spawn) ? spawn : 'all'
  const visible = boardsForSpawn(boards, selected)
  const [preview, open] = useState<{ boards: Board[]; start: number } | null>(
    null
  )
  return (
    <Panel
      title="Board pool"
      headingLevel={2}
      id={poolId}
      tabIndex={-1}
      className="scroll-mt-16 [&>div:first-child>div:first-child]:basis-auto [&>div:first-child>div:last-child]:basis-auto [&>div:first-child]:items-center [&>div:first-child]:justify-between"
      meta={
        <span role="status">
          {visible.length === boards.length ? '' : visible.length + ' of '}
          {boards.length} {boards.length === 1 ? 'board' : 'boards'}
        </span>
      }
      actions={
        <>
          {sets.length > 0 && (
            <select
              aria-label="Filter by spawn set"
              value={selected}
              onChange={(event) => filter(event.target.value)}
              className="min-h-11 max-w-full rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-sm text-primary-wh40k [--select-arrow-space:1.5rem] [background-position:right_4px_center] [background-size:16px_16px]"
            >
              <option value="all">All spawns</option>
              {sets.map((n) => (
                <option key={n} value={n}>
                  Spawn set {n}
                </option>
              ))}
            </select>
          )}
        </>
      }
    >
      {visible.length ? (
        <ul className="grid grid-cols-2 gap-2 min-[375px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-3 xl:grid-cols-4 min-[84rem]:grid-cols-5">
          {visible.map((board, i) => (
            <li key={board.boardId + '-' + board.spawnPointsSet}>
              <button
                type="button"
                onClick={() => open({ boards: visible, start: i })}
                aria-haspopup="dialog"
                className="flex h-full w-full flex-col overflow-hidden rounded-lg border border-(--card-border) bg-(--bg-secondary) text-left text-sm font-semibold hover:border-(--accent) hover:bg-(--hover-bg)"
              >
                <span className="relative block w-full bg-(--hover-bg)">
                  <Art board={board} />
                  <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1.5 py-1 text-xs font-medium text-white">
                    {spawnLabel(board)}
                  </span>
                </span>
                <span className="block text-balance px-1.5 py-1.5 text-xs wrap-anywhere sm:text-sm">
                  {boardDisplayName(board.boardId)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          No boards listed for this season.
        </p>
      )}
      <a
        href={'#' + layoutId}
        className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4 md:hidden"
      >
        <ArrowUp className="size-4" aria-hidden="true" />
        Back to layout
      </a>
      {preview && <Preview {...preview} close={() => open(null)} />}
    </Panel>
  )
}
