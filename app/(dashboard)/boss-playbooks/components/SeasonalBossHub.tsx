'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Loader2, RotateCcw } from 'lucide-react'
import { lapNumbering } from '@/app/components/dashboard-summary/lap-numbering'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { EncounterPicker } from './seasonal-hub/EncounterPicker'
import { mergeReusableRoles } from '@/app/lib/boss-ops/roles'
import type {
  SeasonalBossCardData,
  SeasonalBossHubData,
  SeasonalEncounterData,
  SeasonalHubRoleEntry
} from '../seasonal-hub-utils'
import {
  encounterSectionId,
  loadSeasonalHubSeason,
  reusableRolesFromHubData
} from './seasonal-hub/message-state'
import { OpsPanel } from './seasonal-hub/OpsPanel'

type SwitchRequest = {
  season: string
  cardKey: string | null
  scrollId?: string
  destination: string
}

export function SeasonalBossHub({
  data,
  id,
  tabs,
  active,
  onDirtyChange
}: {
  data: SeasonalBossHubData
  id: string
  tabs: React.ReactNode
  active: boolean
  onDirtyChange: (dirty: boolean) => void
}) {
  const [selectedSeason, setSelectedSeason] = useState(
    String(data.seasonNumber)
  )
  const [cache, setCache] = useState<Record<string, SeasonalBossHubData>>({})
  const seasons = useMemo(
    () => ({
      ...cache,
      ...data.seasonsByNumber,
      [String(data.seasonNumber)]: data
    }),
    [cache, data]
  )
  const [loading, setLoading] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null)
  const [pending, setPending] = useState<SwitchRequest | null>(null)
  const request = useRef(0)
  const [rememberedRolesByGuild, setRememberedRolesByGuild] = useState<
    Record<string, SeasonalHubRoleEntry[]>
  >({})

  const dirty = useRef(false)
  const handleDirty = useCallback(
    (value: boolean) => {
      dirty.current = value
      onDirtyChange(value)
    },
    [onDirtyChange]
  )

  const reusableRoleScope = data.guildCode ?? '__default__'
  const loadedHubData = useMemo(
    () => ({ ...data, seasonsByNumber: seasons }),
    [data, seasons]
  )
  const reusableRolesFromData = useMemo(
    () => reusableRolesFromHubData(loadedHubData),
    [loadedHubData]
  )
  const reusableRoles = useMemo(
    () =>
      mergeReusableRoles(
        reusableRolesFromData,
        rememberedRolesByGuild[reusableRoleScope] ?? []
      ),
    [rememberedRolesByGuild, reusableRoleScope, reusableRolesFromData]
  )

  const rememberReusableRoles = (roles: SeasonalHubRoleEntry[]) => {
    setRememberedRolesByGuild((current) => ({
      ...current,
      [reusableRoleScope]: mergeReusableRoles(
        current[reusableRoleScope] ?? [],
        roles
      )
    }))
  }

  // Apply acknowledged writes to the season in memory. A fresh server
  // snapshot supersedes patches belonging to the previous snapshot.
  const [changes, setChanges] = useState<
    Record<
      string,
      { source: SeasonalBossCardData; value: SeasonalBossCardData }
    >
  >({})
  const [saving, setSaving] = useState(false)
  const activeData: SeasonalBossHubData = seasons[selectedSeason] ?? data
  const sourceCards = useMemo(
    () => activeData.groups.flatMap((group) => group.cards),
    [activeData]
  )
  const cards = useMemo(
    () =>
      sourceCards.map((card) => {
        const entry = changes[card.key]
        return entry?.source === card ? entry.value : card
      }),
    [sourceCards, changes]
  )
  const recordSave = (value: SeasonalBossCardData) => {
    const source = sourceCards.find((card) => card.key === value.key)
    if (source)
      setChanges((prev) => ({ ...prev, [source.key]: { source, value } }))
  }
  const handleSaving = useCallback((value: boolean) => {
    if (value) {
      request.current += 1
      setLoading(null)
    }
    setSaving(value)
  }, [])
  const lap = useMemo(
    () =>
      lapNumbering(
        cards.flatMap((card) =>
          [card.mainEncounter, ...card.sideEncounters].flatMap(
            (encounter) =>
              encounter.battleMetrics?.tokensByLoop.map(
                (loop) => loop.loopIndex
              ) ?? []
          )
        )
      ),
    [cards]
  )
  const selected = cards.find((card) => card.key === selectedKey) ?? cards[0]
  const options = data.seasonOptions ?? []

  // Changing views leaves the editor in place. A hidden panel must not open
  // a discard dialog over the library when a slow response arrives.
  useEffect(() => {
    if (!active) setLoading(null)
    return () => {
      request.current += 1
    }
  }, [active])

  useEffect(() => {
    if (!pendingScrollId) return
    const frame = window.requestAnimationFrame(() => {
      const section = document.getElementById(pendingScrollId)
      section?.focus({ preventScroll: true })
      section?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
        block: 'start'
      })
      setPendingScrollId(null)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [pendingScrollId])

  const apply = (choice: SwitchRequest) => {
    setPending(null)
    handleDirty(false)
    setSelectedSeason(choice.season)
    setSelectedKey(choice.cardKey)
    setPendingScrollId(choice.scrollId ?? null)
  }
  const choose = (choice: SwitchRequest) => {
    // Recheck on arrival, since the user can edit while the new lineup loads.
    if (dirty.current) setPending(choice)
    else apply(choice)
  }
  const selectSeason = async (season: string) => {
    if (saving) return
    const id = ++request.current
    setFailed(null)
    setLoading(null)
    if (season === selectedSeason) return
    const choice = { season, cardKey: null, destination: 'season ' + season }
    if (seasons[season]) {
      choose(choice)
      return
    }
    setLoading(season)
    try {
      const hub = await loadSeasonalHubSeason(season)
      if (request.current !== id) return
      if (hub.guildCode !== data.guildCode) throw new Error('Guild changed')
      setCache((prev) => ({ ...prev, [hub.seasonNumber]: hub }))
      choose(choice)
    } catch {
      if (request.current === id) setFailed(season)
    } finally {
      if (request.current === id) setLoading(null)
    }
  }
  const selectEncounter = (
    card: SeasonalBossCardData,
    side?: SeasonalEncounterData
  ) => {
    if (saving) return
    request.current += 1
    setLoading(null)
    setFailed(null)
    const scrollId = encounterSectionId(card.key, side?.key)
    if (card.key === selected?.key) {
      setPendingScrollId(scrollId)
      return
    }
    choose({
      season: selectedSeason,
      cardKey: card.key,
      scrollId,
      destination: side?.bossName ?? card.bossName
    })
  }

  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <div className="grid min-w-0 items-center gap-2 sm:flex sm:flex-wrap sm:justify-between">
        {tabs}
        <div hidden={!active}>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {options.length > 0 ? (
              <label className="relative min-w-0 max-w-full flex-1 sm:flex-initial">
                <CalendarDays
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                />
                <select
                  aria-label="Raid season"
                  disabled={saving}
                  value={loading ?? selectedSeason}
                  onChange={(event) => {
                    const selected = options.find(
                      (option) => option.value === event.currentTarget.value
                    )
                    if (selected?.available) {
                      void selectSeason(String(selected.seasonNumber))
                    }
                  }}
                  className="min-h-11 w-full min-w-0 max-w-full rounded-lg [--select-arrow-space:1.6rem] [background-size:16px_16px] [background-position:right_4px_center] sm:[--select-arrow-space:2.5rem] border border-(--card-border) bg-(--card-bg) pl-10 text-sm font-semibold text-primary-wh40k"
                >
                  {options.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                      disabled={!option.available}
                    >
                      Season {option.seasonNumber}
                      {option.isCurrent
                        ? ' · Current'
                        : option.offset === -1
                          ? ' · Prior'
                          : option.offset === 1
                            ? ' · Next'
                            : ''}
                      {!option.available ? ' · Unavailable' : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <h2 className="text-lg font-semibold text-primary-wh40k">
                Season {selectedSeason}
              </h2>
            )}
            <span
              role="status"
              className="flex items-center gap-1.5 text-sm text-secondary-wh40k"
            >
              {loading ? (
                <>
                  <Loader2
                    className="size-4 motion-safe:animate-spin"
                    aria-hidden
                  />
                  Loading season {loading} · Viewing {selectedSeason}
                </>
              ) : (
                <>
                  {cards.length} {cards.length === 1 ? 'boss' : 'bosses'}
                </>
              )}
            </span>
          </div>
        </div>
      </div>
      <div
        role="tabpanel"
        id={id + '-season-view'}
        aria-labelledby={id + '-season'}
        hidden={!active}
        className="min-w-0 space-y-(--kit-gap)"
      >
        {saving && (
          <p className="text-sm text-secondary-wh40k" role="status">
            Saving changes. You can switch encounters when the save finishes.
          </p>
        )}
        {failed && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 rounded-lg border border-(--danger) px-3 py-1 text-sm text-primary-wh40k"
          >
            <span className="min-w-0 flex-1">
              Could not load season {failed}. Still viewing season{' '}
              {selectedSeason}.
            </span>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-semibold hover:bg-(--hover-bg)"
              onClick={() => void selectSeason(failed)}
            >
              <RotateCcw aria-hidden className="size-4" />
              Retry
            </button>
          </div>
        )}
        {selected ? (
          <div className="grid min-w-0 grid-cols-1 gap-(--kit-gap) xl:grid-cols-[minmax(15rem,23%)_minmax(0,1fr)]">
            <EncounterPicker
              cards={cards}
              selected={selected}
              showSetup={Boolean(
                activeData.canManageHerald && !activeData.opsLoadFailed
              )}
              onSelect={selectEncounter}
            />
            <div className="min-w-0">
              <OpsPanel
                key={selectedSeason + '-' + selected.key}
                card={selected}
                lap={lap}
                data={activeData}
                reusableRoles={reusableRoles}
                onRememberRoles={rememberReusableRoles}
                onDirtyChange={handleDirty}
                onSaved={recordSave}
                onSaving={handleSaving}
              />
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-(--card-border) p-6 text-center">
            <h2 className="font-semibold text-primary-wh40k">
              No encounters for season {selectedSeason}
            </h2>
            <p className="mt-1 text-sm text-secondary-wh40k">
              {options.some(
                (option) => option.available && option.value !== selectedSeason
              )
                ? 'Choose another season or browse all playbooks.'
                : 'Browse all playbooks to find a boss guide.'}
            </p>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!pending}
        title="Discard unsaved changes?"
        description={`Switching to ${pending?.destination} will discard your edits for ${selected?.bossName} in season ${selectedSeason}.`}
        tone="danger"
        cancelLabel="Keep editing"
        confirmLabel="Discard changes"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) apply(pending)
        }}
      />
    </div>
  )
}
