'use client'
import { useEffect, useState, useMemo, useRef } from 'react'
import { GitCompareArrows, X } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { BarMeter } from '@/app/components/ui/BarMeter'
import type { GuildData } from '../types'
import {
  maxComparison,
  selectedGuilds,
  displayDamage,
  present,
  sortValue,
  guildTag,
  type SortBy
} from '../explore-model'

type Metric = {
  key: SortBy | 'battles'
  title: string
  rank?: boolean
  damage?: boolean
}
const measures: Metric[] = [
  { key: 'ranking', title: 'Raid rank', rank: true },
  { key: 'warRank', title: 'War rank', rank: true },
  { key: 'players', title: 'Active raiders' },
  { key: 'damage', title: 'Total damage', damage: true },
  { key: 'average', title: 'Average damage per battle', damage: true },
  { key: 'battles', title: 'Battles' },
  { key: 'veterans', title: '5-season veterans' }
]
export function useGuildComparison(guilds: GuildData[]) {
  const [keys, save] = useState<string[]>([])
  const selected = useMemo(() => selectedGuilds(keys, guilds), [keys, guilds])
  const [open, show] = useState(false)
  useEffect(() => {
    if (keys.length !== selected.length)
      save(selected.map((row) => row.guild_code))
    if (selected.length < 2) show(false)
  }, [selected, keys.length])
  function toggle(code: string) {
    save((previous) =>
      previous.includes(code)
        ? previous.filter((item) => item !== code)
        : previous.length < maxComparison
          ? [...previous, code]
          : previous
    )
  }
  return {
    selected,
    open: open && selected.length > 1,
    toggle,
    show,
    compareFirst: (rows: GuildData[]) => {
      if (keys.length || rows.length < 2) return
      save(rows.slice(0, maxComparison).map((row) => row.guild_code))
      show(true)
    },
    clear: () => save([])
  }
}

export function CompareGuilds({
  state,
  onClear
}: {
  state: ReturnType<typeof useGuildComparison>
  onClear: () => void
}) {
  const { selected, open, toggle, show, clear } = state
  const title = useRef<HTMLHeadingElement>(null)
  const clearButton = useRef<HTMLButtonElement>(null)
  const compareButton = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)
  useEffect(() => {
    // The quick action and the last usable compare button disappear after
    // activation. Return to a control still available for this selection.
    if (wasOpen.current && !open && document.activeElement === document.body) {
      const destination = compareButton.current ?? clearButton.current
      if (destination) destination.focus()
      else onClear()
    }
    wasOpen.current = open
  }, [open, onClear])
  if (!selected.length) return null
  const same =
    !!selected[0]?.season &&
    selected.every((g) => g.season === selected[0]?.season)
  const estimates = selected.some((row) => row.isObfuscated)
  const columns = selected.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
  const clearAll = () => {
    clear()
    onClear()
  }
  return (
    <>
      <aside
        className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-1 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) p-1 text-sm text-primary-wh40k shadow-md"
        aria-label="Guilds selected"
      >
        <div className="flex min-w-0 items-center gap-1">
          <span role="status" className="px-2 font-semibold tabular-nums">
            {selected.length} / {maxComparison}
            <span className="sr-only"> guilds selected</span>
          </span>
          {selected.map((row) => (
            <button
              type="button"
              aria-label={['Remove', row.guild_name, guildTag(row)]
                .filter(Boolean)
                .join(' ')}
              key={row.guild_code}
              onClick={() => {
                if (selected.length === 1) clearAll()
                else {
                  toggle(row.guild_code)
                  clearButton.current?.focus({ preventScroll: true })
                }
              }}
              className="hidden min-h-11 min-w-11 max-w-28 items-center gap-1 rounded-md bg-(--hover-bg) px-2 font-medium hover:inset-ring-1 md:inline-flex lg:max-w-44"
            >
              <span className="truncate">
                {guildTag(row) || row.guild_name}
              </span>
              <X aria-hidden="true" className="size-4 shrink-0" />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            ref={clearButton}
            variant="ghost"
            className="min-h-11"
            size="sm"
            onClick={clearAll}
          >
            Clear
          </Button>
          {selected.length === 1 ? (
            <span className="flex flex-col px-2 text-xs text-secondary-wh40k">
              <strong className="max-w-32 truncate text-primary-wh40k md:hidden">
                {guildTag(selected[0]!) || selected[0]!.guild_name}
              </strong>
              Pick another guild
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              className="min-h-11 gap-1.5 text-sm"
              ref={compareButton}
              onClick={() => show(true)}
            >
              <GitCompareArrows className="size-4" aria-hidden="true" />
              Compare {selected.length} guilds
            </Button>
          )}
        </div>
      </aside>
      {open && (
        <ModalShell
          ariaLabel="Guild comparison"
          closeLabel="Close comparison"
          onClose={() => show(false)}
          size="lg"
          contentClassName="text-sm"
        >
          <h2
            tabIndex={-1}
            ref={title}
            className="text-lg font-bold tracking-tight"
          >
            Guild comparison
          </h2>
          <p className="text-sm text-secondary-wh40k">
            {same
              ? 'Season ' +
                selected[0]?.season +
                ' · Bars use the highest value in each row.'
              : 'These snapshots cover different or unknown seasons. Compare their figures separately.'}{' '}
            Smaller rank numbers are better.
            {estimates && ' A tilde (~) marks approximate damage.'}
          </p>
          <div className={'grid items-start gap-1 ' + columns}>
            {selected.map((row) => (
              <div
                key={row.guild_code}
                className="flex min-w-0 flex-col items-center gap-0.5 px-1 text-center wrap-anywhere"
              >
                <span className="text-xs font-semibold text-secondary-wh40k">
                  {guildTag(row)}
                </span>
                <strong>{row.guild_name}</strong>
                {!same && (
                  <span className="text-xs text-secondary-wh40k">
                    {row.season ? 'Season ' + row.season : 'No season'}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={'Remove ' + row.guild_name + ' from comparison'}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-1 text-xs font-semibold hover:bg-(--hover-bg)"
                  onClick={() => {
                    toggle(row.guild_code)
                    if (selected.length > 2) title.current?.focus()
                  }}
                >
                  <X className="size-4 max-sm:hidden" aria-hidden="true" />
                  Remove
                </button>
              </div>
            ))}
          </div>
          <div className="divide-y divide-(--card-border) border-y border-(--card-border)">
            {measures.map((metric) => {
              const values = selected.map((row) =>
                metric.key === 'battles'
                  ? row.total_battles
                  : sortValue(row, metric.key)
              )
              const max = Math.max(...values.map((n) => n ?? 0))
              return (
                <div key={metric.key} className="space-y-1.5 py-2 text-center">
                  <h3 className="text-xs font-medium text-secondary-wh40k">
                    {metric.title}
                  </h3>
                  <dl className={'grid gap-2 ' + columns}>
                    {selected.map((row, i) => {
                      const value = values[i]
                      const label =
                        metric.rank && value
                          ? '#' + present(value)
                          : metric.damage
                            ? displayDamage(value, row.isObfuscated)
                            : present(value)
                      return (
                        <div key={row.guild_code} className="min-w-0">
                          <dt className="sr-only">{row.guild_name}</dt>
                          <dd className="space-y-1 text-sm font-bold wrap-anywhere tabular-nums sm:text-lg">
                            {label}
                            {!metric.rank &&
                              same &&
                              value != null &&
                              max > 0 && (
                                <BarMeter
                                  value={(100 * value) / max}
                                  size="xs"
                                  animate={false}
                                  ariaLabel={
                                    row.guild_name +
                                    ' ' +
                                    metric.title +
                                    ' compared with the highest shown'
                                  }
                                />
                              )}
                          </dd>
                        </div>
                      )
                    })}
                  </dl>
                </div>
              )
            })}
          </div>
        </ModalShell>
      )}
    </>
  )
}
