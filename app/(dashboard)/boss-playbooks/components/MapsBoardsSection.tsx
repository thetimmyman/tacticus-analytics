'use client'

import { useEffect, useState } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { PlaybookMap } from './PlaybookMap'

type MapsBoardsSectionProps = {
  bossId: string
}

type BoardEntry = {
  board: string
  path?: string | null
  image_url?: string | null
}

type BoardSection = {
  key: string
  title: string
  subtitle?: string | null
  boards: BoardEntry[]
}

// Title-Case gallery labels; not the "Map 02" badge formatter in seasonal-hub-utils.
const formatBoardLabel = (board: string) => {
  const trimmed = board.trim()
  if (!trimmed) return 'Board'
  const withoutPrefix = trimmed.replace(/^GB_/, '')
  const withSpaces = withoutPrefix
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
  if (!withSpaces) return trimmed
  if (/^\d+$/.test(withSpaces)) return `Board ${withSpaces}`
  // "Belisarius support 01" → "Belisarius Support 01".
  return withSpaces.replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

export function MapsBoardsSection({ bossId }: MapsBoardsSectionProps) {
  const [sections, setSections] = useState<BoardSection[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const response = await fetch('/api/playbooks/' + bossId + '/maps', {
          signal
        })
        if (!response.ok) throw new Error('Maps unavailable')
        const payload = await response.json()
        if (!Array.isArray(payload?.sections)) throw new Error('Missing boards')
        const available: BoardSection[] = payload.sections.filter(
          (section: BoardSection) => section.boards?.length > 0
        )
        if (!signal.aborted) setSections(available)
      } catch {
        if (!signal.aborted) setError(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [bossId, attempt])
  if (error)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
      >
        Couldn’t load the maps.
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
          onClick={() => {
            setError(false)
            setAttempt((n) => n + 1)
          }}
        >
          Retry maps
        </button>
      </div>
    )
  if (!sections)
    return (
      <p role="status" className="py-3 text-sm text-secondary-wh40k">
        Loading maps…
      </p>
    )
  if (!sections.length)
    return (
      <p className="py-3 text-sm text-secondary-wh40k">
        No maps available for this boss yet.
      </p>
    )
  return (
    <div className="space-y-(--kit-gap)">
      {sections.map((section) => (
        <Panel key={section.key} title={section.title} meta={section.subtitle}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-(--kit-gap)">
            {section.boards.map((entry) => (
              <PlaybookMap
                key={entry.board}
                url={entry.image_url ?? null}
                boardId={entry.board}
                boss={section.subtitle || section.title}
                label={formatBoardLabel(entry.board)}
                sizes="(min-width: 640px) 380px, 100vw"
              />
            ))}
          </div>
        </Panel>
      ))}
    </div>
  )
}
