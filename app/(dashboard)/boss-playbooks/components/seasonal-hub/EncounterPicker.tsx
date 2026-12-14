'use client'

import { useId, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Search,
  X
} from 'lucide-react'
import clsx from 'clsx'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { ModalShell } from '@/app/components/ui/ModalShell'
import type {
  SeasonalBossCardData,
  SeasonalEncounterData
} from '../../seasonal-hub-utils'
import { playbookSearchKey } from '../../utils/playbook-helpers'
import { StatusPill } from './encounter-blocks'
import { isEncounterSkipped } from './message-state'

interface PickerProps {
  cards: SeasonalBossCardData[]
  selected: SeasonalBossCardData
  showSetup: boolean
  onSelect: (card: SeasonalBossCardData, side?: SeasonalEncounterData) => void
}

function EncounterList({ cards, selected, showSetup, onSelect }: PickerProps) {
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const key = playbookSearchKey(query)
  const matches = cards.filter((card) =>
    [
      card.difficultyCode,
      card.bossName,
      card.boardLabel,
      card.boardId,
      ...card.sideEncounters.flatMap((side) => [
        side.bossName,
        side.boardLabel,
        side.boardId
      ])
    ].some((text) => playbookSearchKey(text).includes(key))
  )
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2">
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
        />
        <input
          ref={search}
          aria-label="Search encounters"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Boss, stage or map"
          className="min-h-11 w-full rounded-lg border border-(--card-border) bg-(--bg-secondary) pr-11 pl-9 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-lg text-secondary-wh40k hover:bg-(--hover-bg)"
            onClick={() => {
              setQuery('')
              search.current?.focus()
            }}
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      <span className="sr-only" role="status">
        {matches.length} of {cards.length} bosses
      </span>
      <div className="min-h-0 space-y-1 overflow-y-auto overscroll-contain p-1">
        {!matches.length && (
          <p className="p-2 text-sm text-secondary-wh40k">
            No encounters match. Try a boss name or stage.
          </p>
        )}
        {matches.map((card) => {
          const current = card.key === selected.key
          return (
            <div
              key={card.key}
              className={clsx(
                'rounded-lg border',
                current
                  ? 'border-(--primary) bg-[color-mix(in_srgb,var(--primary)_7%,transparent)]'
                  : 'border-(--card-border)'
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(card)}
                aria-current={current || undefined}
                title={card.boardId}
                className="flex min-h-14 w-full items-center gap-2 rounded-lg p-2 text-left text-primary-wh40k hover:bg-(--hover-bg)"
              >
                <span className="shrink-0" aria-hidden>
                  <BossPortrait
                    bossName={card.bossName}
                    lookupName={card.portraitLookupName}
                    size="small"
                    variant="thumbnail"
                    lazy={false}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-tight font-semibold wrap-anywhere">
                    {card.bossName}
                  </span>
                  <span className="mt-1 block text-xs wrap-anywhere text-secondary-wh40k">
                    <b className="text-primary-wh40k">{card.difficultyCode}</b>{' '}
                    · {card.boardLabel}
                  </span>
                </span>
                {showSetup && <StatusPill card={card} />}
              </button>
              {card.sideEncounters.map((side) => {
                const skipped = isEncounterSkipped(side)
                return (
                  <button
                    type="button"
                    key={side.key}
                    title={side.boardId}
                    onClick={() => onSelect(card, side)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k"
                  >
                    <CornerDownRight
                      className="ml-2 size-3.5 shrink-0"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">
                      {side.bossName}
                    </span>
                    <span className="max-w-[39%] text-right wrap-anywhere">
                      {skipped ? 'Skipped' : side.boardLabel}
                    </span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const stepClass =
  'inline-grid size-11 shrink-0 place-items-center rounded-lg border border-(--card-border) bg-(--card-bg) text-primary-wh40k enabled:hover:bg-(--hover-bg) disabled:opacity-40'

export function EncounterPicker(props: PickerProps) {
  const { cards, selected, onSelect } = props
  const [open, setOpen] = useState(false)
  const title = useId()
  const index = cards.indexOf(selected)
  const prev = cards[index - 1]
  const next = cards[index + 1]
  return (
    <>
      <aside
        aria-label="Season encounters"
        className="sticky top-16 hidden max-h-[calc(100dvh-5rem)] min-w-0 flex-col gap-2 self-start rounded-xl border border-(--card-border) bg-(--card-bg) p-2 xl:flex"
      >
        <div className="flex items-center justify-between gap-2 px-1 pt-1 text-sm">
          <h2 className="font-semibold text-primary-wh40k">Encounters</h2>
          <span className="tabular-nums text-secondary-wh40k">
            {index + 1} of {cards.length}
          </span>
        </div>
        <EncounterList {...props} />
      </aside>
      <div className="flex min-w-0 items-center gap-1.5 xl:hidden">
        <button
          aria-label="Previous encounter"
          title={prev?.bossName}
          type="button"
          className={stepClass}
          disabled={!prev}
          onClick={() => prev && onSelect(prev)}
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-1 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)"
        >
          <Search aria-hidden className="size-4" />
          Find encounter{' '}
          <span className="text-xs tabular-nums text-secondary-wh40k">
            {index + 1}/{cards.length}
          </span>
        </button>
        <button
          aria-label="Next encounter"
          title={next?.bossName}
          type="button"
          className={stepClass}
          disabled={!next}
          onClick={() => next && onSelect(next)}
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </div>
      {open && (
        <ModalShell
          size="md"
          titleId={title}
          onClose={() => setOpen(false)}
          closeLabel="Close encounters"
          contentClassName="flex max-h-[min(78dvh,42rem)] flex-col"
        >
          <h2
            className="pr-9 text-lg font-semibold text-primary-wh40k"
            id={title}
          >
            Find encounter
          </h2>
          <EncounterList
            {...props}
            onSelect={(card, side) => {
              setOpen(false)
              onSelect(card, side)
            }}
          />
        </ModalShell>
      )}
    </>
  )
}
