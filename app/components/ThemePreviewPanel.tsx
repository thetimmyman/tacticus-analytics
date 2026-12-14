'use client'

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import {
  Check,
  ChevronDown,
  Eye,
  Palette,
  Search,
  SlidersHorizontal
} from 'lucide-react'
import { Button, Panel } from '@tacticus/ui-kit'
import { FilterBar } from './ui/FilterBar'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import { useTheme } from './ThemeProvider'
import {
  collections,
  filterThemes,
  themeLibrary
} from './theme-library/catalogue'
import { ThemeGrid } from './theme-library/ThemeGrid'

export default function ThemePreviewPanel({
  effects
}: {
  effects?: ReactNode
}) {
  const {
    availableThemes,
    activeThemeChoice,
    theme,
    previewThemeCode,
    previewTheme,
    defaultThemeCode,
    setTheme,
    themeSaveState,
    themeReady
  } = useTheme()
  const [group, setGroup] = useState('all')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState(false)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const effectId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const summary = useRef<HTMLDivElement>(null)
  const entries = useMemo(
    () => themeLibrary(availableThemes, defaultThemeCode),
    [availableThemes, defaultThemeCode]
  )
  const filtered = filterThemes(entries, group, search)
  const active = entries.find((item) => item.code === activeThemeChoice)
  const preview = entries.find((item) => item.code === previewThemeCode)
  const busy = themeSaveState === 'saving'
  const failed = themeSaveState === 'failed'
  const current =
    active?.name ??
    (activeThemeChoice === 'guild' ? 'Guild default' : 'Current theme')
  const shown = preview ?? active
  const name = shown?.name ?? current
  const palette = themeReady && 'name' in theme ? theme : undefined
  const motto = palette?.motto
  const filteredCount = Number(group !== 'all') + Number(search !== '')
  const reset = () => {
    setGroup('all')
    setSearch('')
    searchRef.current?.focus()
  }
  const focusSummary = () => summary.current?.focus({ preventScroll: true })

  useEffect(() => () => previewTheme(null), [previewTheme])
  useEffect(() => {
    if (!previewThemeCode) return
    const onEscape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      )
        return
      if (event.target === searchRef.current && searchRef.current?.value) return
      if (
        event.target instanceof Node &&
        summary.current?.contains(event.target)
      )
        focusSummary()
      previewTheme(null)
    }
    document.addEventListener('keydown', onEscape)
    return () => document.removeEventListener('keydown', onEscape)
  }, [previewThemeCode, previewTheme])

  return (
    <Panel
      headingLevel={2}
      title="Theme library"
      className="overflow-visible [&>div:first-child]:items-center [&>div:first-child>div:first-child]:basis-auto [&>div:first-child>div:last-child]:basis-auto max-sm:[&>div:first-child]:justify-between"
      meta={
        <span className="hidden sm:inline">
          Try a theme across your dashboard before applying it.
        </span>
      }
      actions={
        effects && (
          <Button
            className="min-h-11 gap-2 text-sm max-sm:gap-1 max-sm:px-2"
            type="button"
            variant="outline"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls={effectId}
          >
            <SlidersHorizontal aria-hidden className="size-4" />
            <span className="max-sm:sr-only">Visual</span> Effects
            <ChevronDown
              aria-hidden
              className={'size-4 ' + (expanded ? 'rotate-180' : '')}
            />
          </Button>
        )
      }
    >
      <div className="space-y-(--kit-gap)">
        {effects && (
          <div id={effectId} hidden={!expanded}>
            {reducedMotion && (
              <p className="mb-2 text-sm text-secondary-wh40k">
                Effects are paused while your device requests reduced motion.
                Your choices are saved on this device.
              </p>
            )}
            {expanded && (
              <div className="grid items-start gap-(--kit-gap) lg:grid-cols-2">
                {effects}
              </div>
            )}
          </div>
        )}
        <FilterBar
          inlineSearch
          search={
            <label className="relative min-w-0 grow basis-48">
              <span className="sr-only">Search themes</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-secondary-wh40k"
              />
              <input
                type="search"
                ref={searchRef}
                value={search}
                placeholder="Find a theme"
                title="Search theme names or mottos"
                onChange={(e) => setSearch(e.target.value)}
                className="input-wh40k min-h-11 w-full min-w-0 px-3 pl-9 text-base sm:text-sm"
              />
            </label>
          }
          primaryFilters={
            <select
              aria-label="Theme collection"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="input-wh40k min-h-11 min-w-0 grow basis-36 px-3 text-sm sm:grow-0 sm:basis-52"
            >
              <option value="all">All collections</option>
              {collections.map((item) => {
                const count = entries.filter(
                  (entry) => entry.group === item
                ).length
                return count ? (
                  <option key={item} value={item}>
                    {item} ({count})
                  </option>
                ) : null
              })}
            </select>
          }
          activeCount={filteredCount}
          onReset={reset}
        />
        <div
          tabIndex={-1}
          ref={summary}
          className="sticky top-14 z-10 flex scroll-mt-16 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) p-2 shadow-md focus-visible:outline-2 focus-visible:outline-(--text-primary) sm:p-3"
        >
          <div
            className="flex min-w-0 grow basis-36 items-center gap-2.5"
            role="status"
            aria-atomic="true"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--accent)/15 text-primary-wh40k">
              {preview ? (
                <Eye className="size-5" aria-hidden />
              ) : (
                <Palette aria-hidden className="size-5" />
              )}
            </span>
            <div className="min-w-0 text-xs text-secondary-wh40k">
              <p className="font-medium">
                {preview
                  ? 'Preview'
                  : busy
                    ? 'Saving…'
                    : failed
                      ? 'Applied here only'
                      : themeSaveState === 'saved'
                        ? 'Saved'
                        : 'Current theme'}
              </p>
              <p className="text-sm font-bold wrap-anywhere text-primary-wh40k sm:text-base">
                {name}
                {shown?.code === 'guild' && palette ? ' · ' + palette.name : ''}
              </p>
              {preview ? (
                <p>Current · {current}</p>
              ) : failed ? (
                <p role="alert">Could not save to your profile.</p>
              ) : motto ? (
                <p className="hidden sm:block">{motto}</p>
              ) : null}
            </div>
          </div>
          {preview ? (
            <div className="flex w-full gap-2 sm:w-auto">
              <Button
                className="min-h-11 flex-1 text-sm sm:flex-auto"
                type="button"
                variant="outline"
                onClick={() => {
                  previewTheme(null)
                  focusSummary()
                }}
              >
                Cancel
              </Button>
              <Button
                className="min-h-11 grow gap-1.5 text-sm"
                type="button"
                disabled={!themeReady || busy}
                onClick={() => {
                  void setTheme(preview.code)
                  focusSummary()
                }}
              >
                <Check aria-hidden className="size-4" />
                {themeReady ? 'Apply theme' : 'Loading…'}
              </Button>
            </div>
          ) : failed ? (
            <Button
              className="min-h-11 text-sm"
              type="button"
              onClick={() => {
                void setTheme(activeThemeChoice)
                focusSummary()
              }}
            >
              Retry save
            </Button>
          ) : (
            <span
              className="text-xs font-medium text-secondary-wh40k tabular-nums"
              aria-live="polite"
            >
              {filteredCount ? filtered.length + ' of ' : ''}
              {entries.length} themes
            </span>
          )}
        </div>
        {filtered.length ? (
          <ThemeGrid
            items={filtered}
            active={activeThemeChoice}
            preview={previewThemeCode}
            palette={palette}
            disabled={busy}
            onChoose={(code) =>
              previewTheme(code === activeThemeChoice ? null : code)
            }
          />
        ) : (
          <p
            className="py-6 text-center text-sm text-secondary-wh40k"
            role="status"
          >
            No matching themes. Try a different name or collection.
          </p>
        )}
      </div>
    </Panel>
  )
}
