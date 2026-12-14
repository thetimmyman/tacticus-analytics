'use client'

import { ChevronDown, Search, X } from 'lucide-react'
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { isGuildUuid } from '@/app/lib/format/guild'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'

interface PlayerPickerProps {
  players: string[]
  selected?: string
  guildMap?: Record<string, string>
  onSelect: (player: string) => void
}

const normalize = (value: string) => value.trim().toLowerCase()

// Search stays local until the user commits a choice. The native picker is
// also useful on touch screens and has no suggestion limit.
export function PlayerPicker({
  players,
  selected,
  guildMap,
  onSelect
}: PlayerPickerProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const { labelFor } = useMemberLabels()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const options = useMemo(
    () =>
      players
        .map((name) => ({
          name,
          label: labelFor(name),
          guild: isGuildUuid(guildMap?.[name]) ? undefined : guildMap?.[name]
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [players, guildMap, labelFor]
  )
  const chosen = options.find((option) => option.name === selected)
  const query = normalize(text)
  const matches = options.filter(
    ({ name, label }) =>
      normalize(label).includes(query) || normalize(name).includes(query)
  )
  const visible = matches.slice(0, 10)
  const current = visible[active]
  function reset() {
    setActive(-1)
    setOpen(false)
    setText('')
  }
  function choose(player?: string) {
    if (!player) return
    reset()
    onSelect(player)
  }
  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      if (!open && !text) return
      event.preventDefault()
      event.stopPropagation()
      reset()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const exact = matches.filter(
        ({ name, label }) =>
          normalize(label) === query || normalize(name) === query
      )
      const candidate =
        current ??
        (exact.length === 1
          ? exact[0]
          : matches.length === 1
            ? matches[0]
            : null)
      if (candidate) choose(candidate.name)
      else setOpen(true)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      if (!visible.length) return
      const next =
        event.key === 'ArrowDown'
          ? (active + 1) % visible.length
          : active <= 0
            ? visible.length - 1
            : active - 1
      setActive(next)
      requestAnimationFrame(() =>
        document
          .getElementById(id + '-' + next)
          ?.scrollIntoView?.({ block: 'nearest' })
      )
    }
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        className="relative min-w-0 flex-1"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false)
            setActive(-1)
          }
        }}
      >
        <Search
          aria-hidden
          size={17}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary-wh40k"
        />
        <input
          type="text"
          role="combobox"
          aria-label="Find a player"
          aria-autocomplete="list"
          ref={input}
          autoComplete="off"
          placeholder="Find a player"
          enterKeyHint="search"
          aria-controls={id}
          aria-expanded={open}
          aria-activedescendant={
            open && current ? id + '-' + active : undefined
          }
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setActive(-1)
            setOpen(true)
          }}
          onKeyDown={handleKey}
          onClick={() => {
            if (text) setOpen(true)
          }}
          className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) pl-9 pr-1 not-placeholder-shown:pr-11 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm"
        />
        {text && (
          <button
            type="button"
            aria-label="Clear player search"
            className="absolute right-0 top-0 grid size-11 place-items-center rounded-lg text-secondary-wh40k hover:bg-(--hover-bg)"
            onClick={() => {
              reset()
              input.current?.focus()
            }}
          >
            <X size={17} aria-hidden />
          </button>
        )}
        <div
          hidden={!open}
          className="absolute top-full left-0 z-30 mt-1 w-[min(calc(100vw-3rem),31rem)] max-w-[calc(100vw-3rem)] rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) text-sm shadow-lg sm:w-full"
        >
          <div role="status" className="px-3 py-2 text-xs text-secondary-wh40k">
            {!matches.length
              ? 'No players found'
              : matches.length > visible.length
                ? `Showing ${visible.length} of ${matches.length} matches`
                : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`}
          </div>
          <div
            role="listbox"
            aria-label="Matching players"
            id={id}
            className="max-h-[min(16rem,42dvh)] overflow-y-auto overscroll-contain px-1 pb-1"
          >
            {open &&
              visible.map(({ name, label, guild }, index) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  id={id + '-' + index}
                  key={name}
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(name)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-primary-wh40k hover:bg-(--hover-bg) aria-selected:bg-(--workspace-current-bg) aria-selected:text-primary-wh40k aria-selected:shadow-[inset_3px_0_0_var(--accent)]"
                >
                  <span className="font-semibold wrap-anywhere">{label}</span>
                  {guild && (
                    <span className="text-xs wrap-anywhere">{guild}</span>
                  )}
                </button>
              ))}
          </div>
        </div>
      </div>
      <div className="relative min-w-0 shrink-0 rounded-lg max-sm:focus-within:outline-2 max-sm:focus-within:outline-offset-2 max-sm:focus-within:outline-(--accent)">
        <select
          aria-label="Select player"
          value={chosen?.name ?? ''}
          title={chosen?.label || 'Browse players'}
          disabled={!players.length}
          onChange={(event) => choose(event.target.value)}
          className="min-h-11 w-28 min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm text-primary-wh40k disabled:opacity-60 sm:w-48 lg:w-60"
        >
          <option value="" disabled>
            Browse
          </option>
          {options.map(({ name, label, guild }) => (
            <option key={name} value={name}>
              {label}
              {guild ? ' · ' + guild : ''}
            </option>
          ))}
        </select>
        {/* The full selection is already in the report heading. On phones
            keep the native menu and its checked item without clipping a name. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-between rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-3 text-sm text-primary-wh40k sm:hidden"
        >
          Browse
          <ChevronDown aria-hidden className="size-4" />
        </span>
      </div>
    </div>
  )
}
