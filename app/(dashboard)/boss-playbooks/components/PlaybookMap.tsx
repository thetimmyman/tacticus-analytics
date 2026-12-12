'use client'

import { useId, useRef, useState } from 'react'
import Image from 'next/image'
import { Expand, Map, Minus, Plus } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'

interface PlaybookMapProps {
  url: string | null
  boardId: string
  label: string
  boss: string
  sizes?: string
}

const control =
  'grid size-11 shrink-0 place-items-center rounded-lg border border-(--card-border) text-primary-wh40k enabled:hover:bg-(--hover-bg) disabled:opacity-40'

export function PlaybookMap(props: PlaybookMapProps) {
  return <Board key={props.url ?? props.boardId} {...props} />
}

function Board({
  url,
  boardId,
  label,
  boss,
  sizes = '(min-width: 800px) 400px, 50vw'
}: PlaybookMapProps) {
  const title = useId()
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  const zoomTo = (value: number) => {
    const node = viewport.current
    if (!node) return
    const x = (node.scrollLeft + node.clientWidth / 2) / node.scrollWidth
    const y = (node.scrollTop + node.clientHeight / 2) / node.scrollHeight
    setZoom(value)
    requestAnimationFrame(() => {
      node.scrollLeft = node.scrollWidth * x - node.clientWidth / 2
      node.scrollTop = node.scrollHeight * y - node.clientHeight / 2
    })
  }
  const fallback = (
    <div className="flex aspect-square min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-(--card-border) bg-(--bg-secondary) p-2 text-center text-xs wrap-anywhere text-secondary-wh40k">
      <Map className="size-5 shrink-0" aria-hidden />
      <span className="font-semibold text-primary-wh40k">Map unavailable</span>
      <span>{boardId}</span>
    </div>
  )
  if (!url || failed) return fallback
  const alt = label + ' for ' + boss
  return (
    <>
      <button
        type="button"
        className="group relative block aspect-square w-full min-w-0 overflow-hidden rounded-lg border border-(--card-border) bg-(--bg-secondary) hover:border-accent-wh40k"
        onClick={() => {
          setZoom(1)
          setOpen(true)
        }}
        aria-label={'Expand ' + alt}
        aria-haspopup="dialog"
        title={boardId}
      >
        <Image
          src={url}
          alt={alt}
          fill
          sizes={sizes}
          className="object-contain"
          onError={() => setFailed(true)}
        />
        <span
          aria-hidden
          className="absolute right-1.5 bottom-1.5 grid size-8 place-items-center rounded-md bg-black/80 text-white ring-1 ring-white/25 group-hover:bg-black"
        >
          <Expand className="size-4" />
        </span>
      </button>
      {open && (
        <ModalShell
          size="lg"
          titleId={title}
          closeLabel="Close map"
          onClose={() => setOpen(false)}
          contentClassName="!space-y-2"
        >
          <div>
            <h2
              id={title}
              className="text-base leading-snug font-bold wrap-anywhere"
            >
              {boss} · {label}
            </h2>
            <p className="mt-0.5 text-xs wrap-anywhere text-secondary-wh40k">
              {boardId}
            </p>
          </div>
          <div
            ref={viewport}
            role="region"
            aria-label={alt}
            tabIndex={zoom === 1 ? -1 : 0}
            className="mx-auto aspect-square w-full max-w-[max(9rem,calc(100dvh-15rem))] overflow-auto overscroll-contain rounded-lg border border-(--card-border) bg-(--bg-secondary) focus-visible:outline-2 focus-visible:outline-(--primary)"
          >
            <div
              className="relative aspect-square"
              style={{ width: zoom * 100 + '%' }}
            >
              <Image
                src={url}
                alt={alt}
                fill
                sizes="(min-width: 800px) 1500px, 200vw"
                loading="eager"
                className="object-contain"
                onError={() => {
                  setOpen(false)
                  setFailed(true)
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              className={control}
              type="button"
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => zoomTo(zoom - 0.5)}
            >
              <Minus aria-hidden className="size-4" />
            </button>
            <span
              role="status"
              className="min-w-12 text-center text-sm font-bold tabular-nums"
            >
              {zoom * 100}%
            </span>
            <button
              className={control}
              type="button"
              aria-label="Zoom in"
              disabled={zoom >= 3}
              onClick={() => zoomTo(zoom + 0.5)}
            >
              <Plus aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg px-2 text-sm font-semibold hover:bg-(--hover-bg)"
              onClick={() => zoomTo(1)}
            >
              Fit map
            </button>
          </div>
        </ModalShell>
      )}
    </>
  )
}
