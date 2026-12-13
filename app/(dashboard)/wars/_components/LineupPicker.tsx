'use client'
import { useId, useState, type KeyboardEvent } from 'react'
import { Check, Star } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { getRankName } from '@/app/lib/tacticus/ranks'
import { LineupPortrait } from './LineupPortrait'
import {
  filterAndSortRoster,
  filterMachinesOfWar,
  lookupChoice,
  normalizedStats,
  type TeamChoices,
  type EnrichedRosterUnit
} from './lineup-editor-model'

const styles =
  'min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base sm:text-sm'

export function LineupChoiceList({
  limit,
  compact = false,
  items,
  chosen,
  onPick,
  disabled,
  kind,
  showLevel = false
}: {
  limit?: number
  compact?: boolean
  showLevel?: boolean
  items: EnrichedRosterUnit[]
  chosen: string[]
  onPick: (id: string) => void
  disabled: boolean
  kind: 'Hero' | 'Machine'
}) {
  const [focused, focus] = useState('')
  const hint = useId()
  const full = chosen.length >= (limit ?? (kind === 'Hero' ? 5 : Infinity))
  const active = items.some((u) => u.id === focused) ? focused : items[0]?.id
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const index = buttons.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    const columns = getComputedStyle(
      event.currentTarget
    ).gridTemplateColumns.split(' ').length
    let next = index
    switch (event.key) {
      case 'Home':
        next = 0
        break
      case 'End':
        next = buttons.length - 1
        break
      case 'ArrowDown':
        next = Math.min(buttons.length - 1, index + columns)
        break
      case 'ArrowUp':
        next = Math.max(0, index - columns)
        break
      case 'ArrowRight':
        next = (index + 1) % buttons.length
        break
      case 'ArrowLeft':
        next = (index - 1 + buttons.length) % buttons.length
        break
      default:
        return
    }
    event.preventDefault()
    buttons[next]?.focus()
  }
  return (
    <>
      <span id={hint} className="sr-only">
        Use arrow keys to browse and Space to select or remove.
      </span>
      <div
        role="toolbar"
        aria-label={kind + ' choices'}
        aria-describedby={hint}
        onKeyDown={navigate}
        className={
          compact
            ? 'grid min-w-0 grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] items-stretch gap-1.5 p-1'
            : 'grid min-w-0 grid-cols-3 items-stretch gap-1.5 p-1 min-[27rem]:grid-cols-4 sm:grid-cols-6 sm:gap-2'
        }
      >
        {items.map((unit) => {
          const pressed = chosen.includes(unit.id)
          const locked = disabled || (!pressed && full)
          const { stars, abilities } = normalizedStats(unit)
          const rank = unit.rank == null ? null : getRankName(unit.rank)
          const name = unit.name || unit.id
          return (
            <button
              type="button"
              key={unit.id}
              disabled={disabled}
              aria-disabled={locked}
              aria-pressed={pressed}
              tabIndex={active === unit.id ? 0 : -1}
              onFocus={() => focus(unit.id)}
              onClick={() => {
                if (!locked) onPick(unit.id)
              }}
              className={
                'relative flex min-w-0 flex-col items-center gap-1 rounded-lg border p-1 text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) ' +
                (pressed
                  ? 'border-(--accent) bg-(--hover-bg) inset-ring-1 inset-ring-(--accent)'
                  : locked
                    ? 'cursor-not-allowed border-(--card-border)'
                    : 'border-(--card-border) hover:border-(--accent) hover:bg-(--hover-bg)')
              }
            >
              <span
                className={
                  'block w-full max-w-23 ' +
                  (locked && !pressed ? 'opacity-60 grayscale' : '')
                }
              >
                <LineupPortrait unit={unit} details />
              </span>
              {pressed && (
                <span
                  aria-hidden
                  className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full border-2 border-(--card-bg) bg-accent-wh40k text-on-accent-wh40k"
                >
                  <Check className="size-4" strokeWidth={3} />
                </span>
              )}
              <span className="w-full font-semibold wrap-anywhere">{name}</span>
              {rank && (
                <span className="w-full text-xs wrap-anywhere text-secondary-wh40k">
                  {rank}
                </span>
              )}
              {showLevel && unit.xpLevel != null && (
                <span className="text-xs text-secondary-wh40k">
                  Level {unit.xpLevel}
                </span>
              )}
              {(stars != null || abilities) && (
                <span className="mt-auto flex w-full flex-wrap items-center justify-center gap-x-1 text-xs tabular-nums text-secondary-wh40k">
                  {stars != null && (
                    <span className="inline-flex items-center gap-px">
                      <Star
                        aria-hidden
                        className="size-3"
                        fill="currentColor"
                      />
                      {stars}
                      <span className="sr-only"> stars</span>
                    </span>
                  )}
                  {abilities && (
                    <span className="wrap-anywhere">
                      <span className="sr-only">Ability levels </span>
                      {abilities}
                    </span>
                  )}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </>
  )
}

function options(values: Array<string | undefined>) {
  return Array.from(new Set(values.flatMap((v) => (v ? [v] : [])))).sort(
    (a, b) => a.localeCompare(b)
  )
}
export function HeroChoices({
  source,
  selected,
  roster,
  disabled,
  pick,
  retry,
  needsKey,
  browsingCatalog = false,
  showLevel = false
}: {
  browsingCatalog?: boolean
  showLevel?: boolean
  source: TeamChoices
  selected: string[]
  roster: boolean
  disabled: boolean
  pick: (id: string) => void
  retry?: () => void
  needsKey: boolean
}) {
  const [text, search] = useState('')
  const [faction, setFaction] = useState('all')
  const [alliance, setAlliance] = useState('all')
  const [sort, order] = useState('high')
  const factions = options(source.heroes.map((u) => u.faction))
  const alliances = options(source.heroes.map((u) => u.grandAlliance))
  const sorted = filterAndSortRoster(source.heroes, {
    search: text,
    faction: roster ? faction : 'all',
    alliance: roster ? alliance : 'all',
    sortField:
      !roster || sort === 'name'
        ? 'name'
        : sort === 'faction'
          ? 'faction'
          : 'rank',
    sortDirection: roster && sort === 'high' ? 'desc' : 'asc'
  })
  const count = roster
    ? Number(faction !== 'all') +
      Number(alliance !== 'all') +
      Number(sort !== 'high')
    : 0
  const ids = selected.map((id) => lookupChoice(source, id).id)
  return (
    <>
      <FilterBar
        inlineSearch
        secondaryInlineOnWide
        activeCount={count + Number(!!text)}
        activeSecondaryCount={count}
        secondaryLabel="Filters"
        search={
          <input
            aria-label="Find a hero"
            type="search"
            placeholder="Find a hero"
            value={text}
            onChange={(e) => search(e.target.value)}
            className={styles + ' w-24 flex-1 basis-24'}
          />
        }
        secondaryFilters={
          roster && (
            <>
              {factions.length > 0 && (
                <select
                  aria-label="Faction"
                  value={faction}
                  onChange={(e) => setFaction(e.target.value)}
                  className={styles + ' w-full flex-1 basis-32'}
                >
                  <option value="all">All factions</option>
                  {factions.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              )}
              {alliances.length > 0 && (
                <select
                  aria-label="Alliance"
                  value={alliance}
                  onChange={(e) => setAlliance(e.target.value)}
                  className={styles + ' w-full flex-1 basis-32'}
                >
                  <option value="all">All alliances</option>
                  {alliances.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              )}
              <select
                aria-label="Sort heroes"
                value={sort}
                onChange={(e) => order(e.target.value)}
                className={styles + ' w-full flex-1 basis-32'}
              >
                <option value="high">Highest rank</option>
                <option value="low">Lowest rank</option>
                <option value="name">Name</option>
                <option value="faction">Faction</option>
              </select>
            </>
          )
        }
        onReset={() => {
          search('')
          setFaction('all')
          setAlliance('all')
          order('high')
        }}
      />
      {!roster && !browsingCatalog && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs">
          <p className="min-w-0 flex-1 basis-44">
            {needsKey
              ? 'Add a Player API key in Edit profile to see your roster.'
              : retry
                ? 'Your roster couldn’t load.'
                : 'No roster is connected.'}{' '}
            Choose from the catalog.
          </p>
          {retry && (
            <Button
              type="button"
              className="min-h-11 text-sm"
              variant="outline"
              onClick={retry}
            >
              Retry roster
            </Button>
          )}
        </div>
      )}
      <p role="status" className="my-1.5 text-xs text-secondary-wh40k">
        {sorted.length
          ? sorted.length + ' of ' + source.heroes.length + ' heroes'
          : 'No matching heroes.'}
        {ids.length >= 5
          ? ' · Remove a hero to add another.'
          : roster
            ? ' · Stars and ability levels shown when available.'
            : ''}
      </p>
      {sorted.length > 0 && (
        <LineupChoiceList
          kind="Hero"
          showLevel={showLevel}
          items={sorted}
          chosen={ids}
          disabled={disabled}
          onPick={pick}
        />
      )}
    </>
  )
}

export function MachineChoices({
  source,
  selected,
  disabled,
  pick
}: {
  source: TeamChoices
  selected: string | null
  disabled: boolean
  pick: (id: string | null) => void
}) {
  const [text, search] = useState('')
  const machines = filterMachinesOfWar(source.machines, text).map((u) =>
    lookupChoice(source, u.unit_id)
  )
  const current = selected ? lookupChoice(source, selected).id : null
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Find a machine"
          type="search"
          placeholder="Search"
          value={text}
          onChange={(e) => search(e.target.value)}
          className={styles + ' w-36 flex-1'}
        />
        {current && (
          <Button
            type="button"
            className="min-h-11 text-sm"
            disabled={disabled}
            variant="outline"
            onClick={() => pick(null)}
          >
            Remove machine
          </Button>
        )}
      </div>
      <p role="status" className="my-1.5 text-xs text-secondary-wh40k">
        {machines.length
          ? 'Choose one optional Machine of War.'
          : source.machines.length
            ? 'No matching machines.'
            : 'No machines are available.'}
      </p>
      {!!machines.length && (
        <LineupChoiceList
          kind="Machine"
          items={machines}
          chosen={current ? [current] : []}
          disabled={disabled}
          onPick={(id) => pick(id === current ? null : id)}
        />
      )}
    </>
  )
}
