'use client'

import { useMemo, useRef, useState } from 'react'
import { Button, Chip, Panel, SegmentedToggle } from '@tacticus/ui-kit'
import {
  ChevronDown,
  Download,
  RotateCcw,
  Save,
  Search,
  Swords,
  X
} from 'lucide-react'
import { MobileActionBar } from '@/app/components/ui/MobileActionBar'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { BossLink } from '@/app/components/ui/BossLink'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  bossGroups,
  changedKeys,
  changePreference,
  type Mapping,
  type Preferences,
  type Target,
  type Preference
} from './model'

type Filter = 'all' | 'preferred' | 'avoid' | 'edited'
const choices: { value: Preference; label: string }[] = [
  { value: 'preferred', label: 'Preferred' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'avoid', label: 'Avoid' }
]
const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'preferred', label: 'Preferred' },
  { value: 'avoid', label: 'Avoid' },
  { value: 'edited', label: 'Edited' }
]
interface Props {
  playerId: string
  guildCode: string
  catalog: Mapping[]
  saved: Preferences
  status: 'idle' | 'saving' | 'saved' | 'error'
  draft: Preferences
  edit: (next: Preferences) => void
  save: () => Promise<void>
}

function downloadPreferences(
  playerId: string,
  guildCode: string,
  preferences: Preferences
) {
  const data = {
    playerId,
    guildCode,
    preferences,
    exportedAt: new Date().toISOString(),
    bossCount: Object.keys(preferences).length
  }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  )
  const a = document.createElement('a')
  a.href = url
  a.download = `boss-preferences-${playerId}-${guildCode}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function choose(value: string | undefined): Preference {
  return value === 'preferred' || value === 'avoid' ? value : 'neutral'
}

export function PreferenceEditor({
  playerId,
  guildCode,
  saved,
  draft,
  status,
  edit,
  save,
  catalog
}: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const input = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const [clearAll, setClearAll] = useState(false)
  const [focused, setFocused] = useState<string | null>(null)
  const saving = status === 'saving'
  const groups = useMemo(() => bossGroups(catalog, saved), [catalog, saved])
  const known = new Set(
    groups.flatMap((group) =>
      [...group.main, ...group.primes].map((option) => option.key)
    )
  )
  const older = Object.keys(draft).filter((key) => !known.has(key))
  const changed = new Set(changedKeys(saved, draft))
  const values = Object.values(draft)
  const preferred = values.filter((v) => v === 'preferred').length
  const avoided = values.filter((v) => v === 'avoid').length
  const featured = groups
    .filter((group) => group.main.some((row) => draft[row.key] === 'preferred'))
    .slice(0, 3)
  const query = search.trim().toLowerCase()
  const matches = (option: Target) =>
    filter === 'all' ||
    (filter === 'edited'
      ? changed.has(option.key)
      : draft[option.key] === filter)
  const visible = groups.filter((group) => {
    if (group.boss === focused) return true
    const nameMatch = group.label.toLowerCase().includes(query)
    return [...group.main, ...group.primes].some(
      (option) =>
        matches(option) &&
        (nameMatch || option.name.toLowerCase().includes(query))
    )
  })
  function showAll() {
    setSearch('')
    setFilter('all')
  }

  function options(target: Target, showName: boolean, parent?: string) {
    const preference = choose(draft[target.key])
    const tone =
      preference === 'neutral'
        ? '[&_button[aria-checked=true]]:bg-(--dropdown-bg-solid) [&_button[aria-checked=true]]:text-primary-wh40k [&_button[aria-checked=true]]:inset-ring-1 [&_button[aria-checked=true]]:inset-ring-(--text-secondary)'
        : preference === 'avoid'
          ? '[&_button[aria-checked=true]]:bg-(--error-bg) [&_button[aria-checked=true]]:text-primary-wh40k [&_button[aria-checked=true]]:inset-ring-1 [&_button[aria-checked=true]]:inset-ring-(--danger)'
          : ''
    const label = parent ? target.name + ' · ' + parent : target.name
    return (
      <div className="min-w-0 space-y-1" key={target.key}>
        {showName && (
          <div className="flex flex-wrap items-center justify-between gap-1 text-sm font-medium wrap-anywhere">
            <span>{target.name}</span>
            {changed.has(target.key) && <Chip tone="accent">Edited</Chip>}
          </div>
        )}
        {target.shared?.length ? (
          <p className="text-xs text-secondary-wh40k wrap-anywhere">
            Also applies to {target.shared.join(', ')}.
          </p>
        ) : null}
        <SegmentedToggle
          label={label}
          value={preference}
          options={choices}
          disabled={saving}
          onChange={(next) => edit(changePreference(draft, target.key, next))}
          className={`w-full [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:px-1.5 ${tone}`}
        />
      </div>
    )
  }

  return (
    <Panel flush className="overflow-visible" aria-label="Boss preferences">
      <details className="group/bosses min-w-0">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-(--kit-pad) py-3 hover:bg-(--hover-bg) [&::-webkit-details-marker]:hidden">
          {featured.length ? (
            <span
              aria-hidden="true"
              className="flex shrink-0 -space-x-2 max-sm:[&>*:nth-child(n+2)]:hidden"
            >
              {featured.map((group) => (
                <span
                  key={group.boss}
                  className="overflow-hidden rounded-full ring-2 ring-(--card-bg)"
                >
                  <BossPortrait
                    bossName={group.boss}
                    size="small"
                    variant="thumbnail"
                    lazy={false}
                  />
                </span>
              ))}
            </span>
          ) : (
            <Swords className="size-5 shrink-0" aria-hidden="true" />
          )}
          <span className="flex min-w-0 grow flex-wrap items-center justify-between gap-2">
            <span>
              <span className="block text-base font-semibold">
                Boss preferences
              </span>
              <span className="block text-xs text-secondary-wh40k">
                {groups.length
                  ? 'Choose main bosses and primes for raid assignments.'
                  : 'No bosses are available yet.'}
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <Chip tone={preferred ? 'good' : 'neutral'}>
                {preferred} preferred
              </Chip>
              <Chip>{avoided} to avoid</Chip>
              {changed.size > 0 && (
                <Chip tone="warn">{changed.size} unsaved</Chip>
              )}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-5 shrink-0 group-open/bosses:rotate-180"
          />
        </summary>
        <div className="space-y-(--kit-gap) border-t border-(--card-border) p-(--kit-pad)">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-auto basis-52">
              <Search
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-secondary-wh40k"
                aria-hidden="true"
              />
              <input
                ref={input}
                type="search"
                aria-label="Find a boss or prime"
                className="input-wh40k min-h-11 w-full pr-11 pl-9 text-sm [&::-webkit-search-cancel-button]:hidden"
                value={search}
                placeholder="Find a boss or prime"
                onChange={(event) => setSearch(event.target.value)}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch('')
                    input.current?.focus()
                  }}
                  className="absolute inset-y-0 right-0 grid min-h-11 w-11 place-items-center rounded-md hover:bg-(--hover-bg)"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <SegmentedToggle
              options={filters}
              label="Filter boss preferences"
              value={filter}
              onChange={setFilter}
              className="min-w-0 max-sm:w-full [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:px-1.5 sm:[&_button]:px-3"
            />
            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2 text-sm"
              onClick={() => downloadPreferences(playerId, guildCode, draft)}
            >
              <Download className="size-4" aria-hidden="true" />
              Export JSON
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 gap-2 text-sm"
              disabled={saving || !values.length}
              onClick={() => setClearAll(true)}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset all
            </Button>
          </div>
          {older.length > 0 && (
            <p className="text-sm text-secondary-wh40k">
              Kept {older.length} earlier{' '}
              {older.length === 1 ? 'choice' : 'choices'} outside the current
              boss list. Reset all includes these choices.
            </p>
          )}
          {!visible.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p role="status">
                {groups.length === 0
                  ? 'No bosses are available yet.'
                  : filter === 'edited' && !changed.size
                    ? 'No pending edits.'
                    : 'No matching bosses or primes.'}
              </p>
              {groups.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 text-sm"
                  onClick={showAll}
                >
                  Show all bosses
                </Button>
              )}
            </div>
          ) : (
            <div className="grid min-w-0 items-start gap-2 sm:grid-cols-2 xl:grid-cols-3 [&_:is(a,button,summary)]:scroll-mb-44">
              {visible.map((group) => {
                const nameMatch = group.label.toLowerCase().includes(query)
                const primes = nameMatch
                  ? group.primes
                  : group.primes.filter((prime) =>
                      prime.name.toLowerCase().includes(query)
                    )
                const affected = primes.filter((prime) =>
                  changed.has(prime.key)
                ).length
                const reveal = !!query || filter !== 'all'
                return (
                  <div
                    key={group.boss}
                    className="min-w-0 space-y-2 rounded-lg border border-(--card-border) p-2.5"
                    onFocus={() => setFocused(group.boss)}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget))
                        setFocused(null)
                    }}
                  >
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
                      <BossLink
                        bossName={group.boss}
                        showPortrait
                        portraitVariant="thumbnail"
                        className="inline-flex min-h-11 min-w-0 items-center text-sm font-semibold wrap-anywhere"
                      >
                        {group.label}
                      </BossLink>
                      {group.main.length === 1 &&
                        group.main.some((option) =>
                          changed.has(option.key)
                        ) && <Chip tone="accent">Edited</Chip>}
                    </div>
                    {group.main.map((target) =>
                      options(target, group.main.length > 1)
                    )}
                    {primes.length > 0 && (
                      <details
                        className="group/primes min-w-0 border-t border-(--card-border)"
                        open={reveal}
                      >
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
                          <span>
                            <span className="sr-only">{group.label} · </span>
                            {primes.length}{' '}
                            {primes.length === 1 ? 'prime' : 'primes'}
                          </span>
                          {!!affected && (
                            <Chip className="ml-auto">{affected} edited</Chip>
                          )}
                          <ChevronDown
                            className="size-4 shrink-0 group-open/primes:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="space-y-3 pb-1">
                          {primes.map((prime) =>
                            options(prime, true, group.label)
                          )}
                        </div>
                      </details>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <MobileActionBar
            label="Boss preference actions"
            className={`mx-0! mb-0! justify-end rounded-lg bg-(--dropdown-bg-solid)! px-2! py-2! lg:bottom-2! ${changed.size ? 'lg:sticky! border shadow-lg' : 'static!'}`}
            actions={
              <>
                {status === 'error' ? (
                  <p role="alert" className="basis-full text-sm wrap-anywhere">
                    Could not confirm your save. Your edits are still here. Try
                    again.
                  </p>
                ) : (
                  <p role="status" className="mr-auto text-xs sm:text-sm">
                    {status === 'saved' ? (
                      'Boss preferences saved.'
                    ) : changed.size ? (
                      <>
                        {changed.size}
                        <span className="max-sm:sr-only"> unsaved</span>{' '}
                        {changed.size === 1 ? 'edit' : 'edits'}
                      </>
                    ) : (
                      'No pending changes'
                    )}
                  </p>
                )}
                {changed.size > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 text-sm max-sm:px-2!"
                    aria-label="Discard changes"
                    onClick={() => edit(saved)}
                    disabled={saving}
                  >
                    <span>
                      Discard<span className="max-sm:hidden"> changes</span>
                    </span>
                  </Button>
                )}
                <Button
                  type="button"
                  className="min-h-11 gap-2 text-sm max-sm:px-3!"
                  aria-label={saving ? 'Saving…' : 'Save preferences'}
                  disabled={saving || !changed.size}
                  onClick={() => void save()}
                >
                  <Save className="size-4 shrink-0" aria-hidden="true" />
                  {saving ? (
                    'Saving…'
                  ) : (
                    <span>
                      Save<span className="max-sm:hidden"> preferences</span>
                    </span>
                  )}
                </Button>
              </>
            }
          />
        </div>
      </details>
      <ConfirmDialog
        open={clearAll}
        title="Reset all boss preferences?"
        description="All choices, including primes and earlier preferences, will return to neutral in this draft. Save preferences to apply the reset."
        tone="warning"
        confirmLabel="Reset draft"
        onCancel={() => setClearAll(false)}
        onConfirm={() => {
          edit({})
          showAll()
          setClearAll(false)
        }}
      />
    </Panel>
  )
}
