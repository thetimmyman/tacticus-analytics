'use client'
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { RefreshCw } from 'lucide-react'
import { Button, PageHeader, Panel, SegmentedToggle } from '@tacticus/ui-kit'
import { usePlayerRoster } from '@/app/lib/hooks/shared'
import { linkedTeam, validAttack, teamSize } from '@/app/lib/war/team-analysis'
import { useHeroMappings } from '../../_hooks/useWarLineups'
import { periods, type HeroPeriod } from '../../_components/hero-results'
import {
  lineupChoices,
  lookupChoice,
  type EnrichedRosterUnit
} from '../../_components/lineup-editor-model'
import { teamHref, defaultChoice } from '../../_components/combinations'
import { HeroChoices } from '../../_components/LineupPicker'
import { AttackTeam } from './AttackTeam'
import { TeamResults } from './TeamResults'

function unitKey(unit: EnrichedRosterUnit) {
  return unit.heroMapping?.unit_id || unit.engineId || unit.id
}

function Builder({
  guildCode,
  team,
  raidSeason
}: {
  guildCode: string
  team: string | null
  raidSeason: string | null
}) {
  const [selection, select] = useState(() => linkedTeam(team))
  const [invalidLink, dismiss] = useState(!!team && !selection.length)
  const [pool, choosePool] = useState<'roster' | 'all'>('roster')
  const [period, setPeriod] = useState<HeroPeriod>(4)
  const [pinned, pin] = useState<string[]>()
  const [editing, edit] = useState(true)
  const [refreshing, refresh] = useState(false)
  const catalog = useHeroMappings()
  const roster = usePlayerRoster()
  const mine = useMemo(
    () => lineupChoices(catalog.data, roster.heroes),
    [catalog.data, roster.heroes]
  )
  const all = useMemo(() => lineupChoices(catalog.data, []), [catalog.data])
  const personal = !!roster.heroes.length
  const rosterMode = personal && pool === 'roster'
  const source = rosterMode ? mine : all
  const attackers = selection.map((id) => lookupChoice(mine, id))
  const keys = attackers.map(unitKey)
  const ready =
    validAttack(keys) &&
    attackers.every((u) => u.heroMapping?.category !== 'MOW')
  const unchanged = pinned?.every((key) => keys.includes(key))
  const choices = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const focusTop = () =>
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true })
      top.current?.scrollIntoView({ block: 'start' })
    })
  function update(next: string[]) {
    select(next)
    dismiss(false)
    edit(true)
  }
  function pick(id: string) {
    const key = unitKey(lookupChoice(source, id))
    if (keys.includes(key)) update(keys.filter((k) => k !== key))
    else if (keys.length < teamSize) update([...keys, key])
  }
  const rosterError = roster.error instanceof Error ? roster.error.message : ''
  const missingKey = /api key/i.test(rosterError)
  const lineupHref =
    '/wars/lineups/offense' +
    (raidSeason ? '?season=' + encodeURIComponent(raidSeason) : '')
  const legend = mine.heroes.filter(
    (u) => (u.progressionIndex ?? 0) >= 12
  ).length
  const mythic = mine.heroes.filter(
    (u) => (u.progressionIndex ?? 0) >= 16
  ).length
  const showPicker = editing || !ready
  return (
    <>
      <div
        ref={top}
        tabIndex={-1}
        role="region"
        aria-label={showPicker ? 'Choose your attackers' : 'Team report'}
      >
        <PageHeader
          title="Team Analysis"
          description="Your guild’s attacks with these five heroes, in any order."
          className="items-center justify-between [&>div:first-child]:basis-40 [&>div:first-child]:grow [&>div:last-child]:basis-auto"
          actions={
            <select
              aria-label="War seasons"
              className="min-h-11 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-sm font-medium"
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value) as HeroPeriod)}
            >
              {periods.map((p) => (
                <option key={p} value={p}>
                  {p === 1 ? 'Latest season' : 'Last ' + p + ' seasons'}
                </option>
              ))}
            </select>
          }
        />
      </div>
      {pinned && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm">
          <p className="min-w-0 flex-1 basis-32 py-1.5 text-xs wrap-anywhere sm:text-sm">
            <span className="font-semibold">Team pinned. </span>
            {unchanged
              ? 'Swap at least one hero.'
              : showPicker
                ? 'Choose five to compare.'
                : 'Compare guild attacks.'}
          </p>
          <Button
            type="button"
            variant="outline"
            className="my-1 min-h-11 px-2 text-sm"
            onClick={() => {
              pin(undefined)
              focusTop()
            }}
          >
            End comparison
          </Button>
        </div>
      )}
      {(invalidLink || (!ready && selection.length === teamSize)) && (
        <p role="alert" className="text-sm">
          This lineup needs five different heroes. Replace a duplicate or choose
          a new team.
        </p>
      )}
      <div className="grid min-w-0 items-start gap-(--kit-gap) xl:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
        <div
          className={
            showPicker
              ? 'min-w-0 [@media(min-height:42rem)]:sticky top-[calc(3rem+env(safe-area-inset-top))] z-20 xl:top-16'
              : 'min-w-0 xl:sticky xl:top-16'
          }
        >
          <AttackTeam
            attackers={attackers}
            editing={showPicker}
            ready={ready && !unchanged}
            find={
              roster.isLoading || (!rosterMode && catalog.isLoading)
                ? undefined
                : () => {
                    const search =
                      choices.current?.querySelector<HTMLInputElement>(
                        'input[type="search"]'
                      )
                    search?.focus({ preventScroll: true })
                    search?.scrollIntoView({ block: 'start' })
                  }
            }
            remove={(index) => update(keys.filter((_, i) => i !== index))}
            clear={() => {
              update([])
              focusTop()
            }}
            toggle={() => {
              edit(!showPicker)
              focusTop()
            }}
          />
        </div>
        <div
          ref={choices}
          hidden={!showPicker}
          className="min-w-0 space-y-2 [&_button]:scroll-mt-60 [&_input]:scroll-mt-60 [&_select]:scroll-mt-60 xl:[&_button]:scroll-mt-4 xl:[&_input]:scroll-mt-4 xl:[&_select]:scroll-mt-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            {personal ? (
              <SegmentedToggle<'roster' | 'all'>
                label="Hero source"
                value={pool}
                onChange={choosePool}
                className="[&_button]:min-h-11 [&_button]:px-2 sm:[&_button]:px-4 sm:[&_button]:text-sm"
                options={[
                  { value: 'roster', label: 'My roster' },
                  { value: 'all', label: 'All heroes' }
                ]}
              />
            ) : (
              <h2 className="text-sm font-semibold">All heroes</h2>
            )}
            {personal && (
              <Button
                aria-label="Refresh roster"
                type="button"
                variant="outline"
                disabled={refreshing}
                className="min-h-11 min-w-11 gap-2 px-2 text-sm"
                onClick={async () => {
                  refresh(true)
                  try {
                    await roster.refetch()
                  } finally {
                    refresh(false)
                  }
                }}
              >
                <RefreshCw
                  aria-hidden
                  className={
                    'size-4 ' + (refreshing ? 'motion-safe:animate-spin' : '')
                  }
                />
                <span className="hidden sm:inline">Refresh roster</span>
              </Button>
            )}
          </div>
          {rosterMode && (
            <p className="text-xs text-secondary-wh40k">
              {mine.heroes.length} heroes · {legend} Legendary or higher ·{' '}
              {mythic} Mythic
            </p>
          )}
          {roster.error && personal && (
            <p role="status" className="text-sm">
              Could not refresh. Showing the last roster.
            </p>
          )}
          {catalog.isError && (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              Hero catalog unavailable.
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-sm"
                onClick={() => void catalog.refetch()}
              >
                Retry catalog
              </Button>
            </p>
          )}
          {roster.isLoading || (!rosterMode && catalog.isLoading) ? (
            <Panel>
              <p role="status" className="text-sm">
                Loading heroes…
              </p>
            </Panel>
          ) : (
            <HeroChoices
              source={source}
              selected={keys}
              roster={rosterMode}
              disabled={false}
              pick={pick}
              needsKey={missingKey}
              showLevel
              browsingCatalog={personal}
              retry={roster.error ? () => void roster.refetch() : undefined}
            />
          )}
          <Link
            className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            href={lineupHref}
          >
            Browse global lineups
          </Link>
        </div>
        {!showPicker && (
          <TeamResults
            guildCode={guildCode}
            request={{ heroKeys: keys, seasonCount: period }}
            source={mine}
            lineupHref={teamHref('/wars/lineups/offense', raidSeason, {
              ...defaultChoice(5),
              min: 1,
              sort: 'uses',
              search: attackers.map((u) => u.name || u.id).join(', ')
            })}
            pinned={pinned}
            compare={() => {
              pin(keys)
              edit(true)
              focusTop()
            }}
            swap={() => {
              if (!pinned) return
              select(pinned)
              pin(keys)
              focusTop()
            }}
          />
        )}
      </div>
    </>
  )
}
export default function TeamAnalyzerPage({
  guildCode
}: {
  guildCode: string | null
}) {
  const params = useSearchParams()
  const team = params.get('team')
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      {guildCode ? (
        <Builder
          key={JSON.stringify([guildCode, team])}
          team={team}
          guildCode={guildCode}
          raidSeason={params.get('season')}
        />
      ) : (
        <>
          <PageHeader title="Team Analysis" />
          <Panel>
            <p className="text-sm">
              Join a guild to check attacks with a team of five.
            </p>
          </Panel>
        </>
      )}
    </div>
  )
}
