'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Crosshair, Search, RefreshCw } from 'lucide-react'
import {
  Button,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton
} from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import type { MyAttack, MyAttackOutcome } from '@/app/lib/war/my-attacks'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import { useLineup } from '../_components/BattleLineups'
import { useMyAttacks } from './useMyAttacks'
import { AttackRecord } from './AttackRecord'
import { AttackHistory, InspectAttack } from './AttackHistory'

type Scope = MyAttackOutcome | 'all'

function includesWord(attack: MyAttack, q: string) {
  return [
    attack.opponentGuildName,
    attack.defenderName,
    attack.zoneType && zoneDisplayName(attack.zoneType),
    ...attack.attackerUnits.map((unit) => unit.name),
    ...attack.defenderUnits.map((unit) => unit.name)
  ].some((label) => label?.toLowerCase().includes(q))
}

export default function MyWarClient() {
  const {
    data,
    isPending,
    error,
    isFetching,
    isFetchNextPageError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch
  } = useMyAttacks()
  const [text, search] = useState('')
  const [scope, filter] = useState<Scope>('all')
  const field = useRef<HTMLInputElement>(null)
  const [selected, inspect] = useState<MyAttack | null>(null)
  const content = useRef<HTMLDivElement>(null)
  const pending = useRef<{
    from: HTMLButtonElement
    visible: number | null
  } | null>(null)
  const lineup = useLineup()
  const attacks = useMemo(() => {
    const seen = new Set<string>()
    const result: MyAttack[] = []
    for (const page of data?.pages ?? [])
      for (const attack of page.attacks) {
        if (seen.has(attack.id)) continue
        seen.add(attack.id)
        result.push({
          ...attack,
          attackerUnits: lineup(attack.attackerUnits),
          defenderUnits: lineup(attack.defenderUnits)
        })
      }
    return result
  }, [data, lineup])
  const query = text.trim().toLowerCase()
  const rows = attacks.filter(
    (attack) =>
      (scope === 'all' || attack.outcome === scope) &&
      (!query || includesWord(attack, query))
  )
  const refresh = () => void refetch({ cancelRefetch: false })
  const next = (from: HTMLButtonElement, older = false) => {
    pending.current = { from, visible: older ? rows.length : null }
    void fetchNextPage({ cancelRefetch: false })
  }
  const blocked = !!data?.pages.at(-1)?.hasMore && !hasNextPage
  // On a long list the footer moves down when rows arrive. Keep the reader
  // on the first new attack unless they have moved to another control.
  useEffect(() => {
    const request = pending.current
    if (!request || isFetching) return
    pending.current = null
    const root = content.current
    if (
      !root ||
      (document.activeElement !== document.body &&
        document.activeElement !== request.from)
    )
      return
    const fallback = root.querySelector<HTMLElement>(
      error || blocked ? '[role=alert]' : '[role=status]'
    )
    let target: HTMLElement | undefined | null
    if (!error && !blocked) {
      if (request.visible != null) {
        target = Array.from(
          root.querySelectorAll<HTMLElement>('[data-attack-inspect]')
        ).filter((button) => button.getClientRects().length > 0)[
          request.visible
        ]
      } else if (request.from.isConnected) target = request.from
    }
    if (target && request.visible != null) {
      target.focus({ preventScroll: true })
      target.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: 'instant'
      })
    } else {
      const focus = target ?? fallback
      focus?.focus()
    }
  }, [blocked, data, error, isFetching])
  const heading = (
    <PageHeader
      title="My War"
      description="Your attacks, newest first. A win clears the defending team."
    />
  )
  if (isPending)
    return (
      <>
        {heading}
        <div
          role="status"
          aria-label="Loading your attacks"
          className="space-y-2"
        >
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-28 rounded-lg" />
          ))}
        </div>
      </>
    )
  if (error && !attacks.length)
    return (
      <>
        {heading}
        <Panel>
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 text-sm text-primary-wh40k"
          >
            <p>
              Your attacks could not be loaded. Check your connection and try
              again.
            </p>
            <Button
              className="min-h-11"
              type="button"
              variant="outline"
              onClick={refresh}
              disabled={isFetching}
            >
              Try again
            </Button>
          </div>
        </Panel>
      </>
    )
  if (!data?.pages.every((page) => page.linked))
    return (
      <>
        {heading}
        <Panel>
          <EmptyState
            icon={Crosshair}
            title="Link your player profile to see your attacks"
            action={
              <Link
                href="/profile"
                className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary-wh40k underline underline-offset-4"
              >
                Open profile
              </Link>
            }
          >
            Your attacks are matched to your linked player and guild.
          </EmptyState>
        </Panel>
      </>
    )
  if (!attacks.length && !blocked)
    return (
      <>
        {heading}
        <Panel>
          <EmptyState
            icon={Crosshair}
            title="No recorded attacks yet"
            action={
              <Link
                href="/wars"
                className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary-wh40k underline underline-offset-4"
              >
                Open war reports
              </Link>
            }
          >
            Attacks will appear when your guild imports a war you played in.
          </EmptyState>
        </Panel>
      </>
    )
  return (
    <div className="space-y-(--kit-gap)">
      {heading}
      {attacks.length > 0 && (
        <AttackRecord attacks={attacks} onInspect={inspect} />
      )}
      <Panel aria-label="Attack history">
        <div ref={content} className="space-y-3 text-sm text-primary-wh40k">
          <FilterBar
            inlineSearch
            search={
              <label className="relative min-w-0 flex-1 basis-44">
                <span className="sr-only">
                  Search loaded attacks by opponent, defender, zone or hero
                </span>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                />
                <input
                  ref={field}
                  type="search"
                  value={text}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Hero, zone, rival"
                  className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pr-2 pl-9 text-base text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm"
                />
              </label>
            }
            primaryFilters={
              <select
                aria-label="Outcome"
                value={scope}
                onChange={(e) => filter(e.target.value as Scope)}
                className="min-h-11 min-w-0 flex-1 basis-32 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-sm text-primary-wh40k sm:max-w-52 [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]"
              >
                <option value="all">All outcomes</option>
                <option value="win">Wins</option>
                <option value="loss">Losses</option>
                <option value="unknown">Not recorded</option>
              </select>
            }
            activeCount={Number(!!text) + Number(scope !== 'all')}
            onReset={() => {
              search('')
              filter('all')
              field.current?.focus()
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              role="status"
              tabIndex={-1}
              aria-atomic="true"
              className="min-w-0 flex-1 basis-40 text-secondary-wh40k"
            >
              {scope !== 'all' || query ? rows.length + ' of ' : ''}
              {attacks.length} {attacks.length === 1 ? 'attack' : 'attacks'}{' '}
              loaded
              {isFetchingNextPage
                ? ' · Loading…'
                : hasNextPage && !error
                  ? ' · More available'
                  : ''}
            </p>
            {hasNextPage && !error && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-sm"
                disabled={isFetching}
                onClick={(event) => next(event.currentTarget)}
              >
                Load more
              </Button>
            )}
          </div>
          {(error || blocked) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) p-2">
              <p role="alert" tabIndex={-1} className="flex-1 basis-48">
                {isFetchNextPageError
                  ? 'Could not load more attacks. Your previous results are still shown.'
                  : blocked
                    ? 'History is incomplete. No further attacks could be loaded.'
                    : 'Refresh failed. Showing the last available attacks.'}
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-sm"
                disabled={isFetching}
                onClick={
                  isFetchNextPageError
                    ? (event) => next(event.currentTarget)
                    : refresh
                }
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                {isFetchNextPageError ? 'Retry page' : 'Refresh history'}
              </Button>
            </div>
          )}
          {rows.length ? (
            <AttackHistory rows={rows} onInspect={inspect} />
          ) : (
            <p className="py-2 text-secondary-wh40k">
              No matches in the loaded attacks. Try another search or reset the
              filters.
            </p>
          )}
          {hasNextPage && !error && rows.length > 4 && (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-sm"
                disabled={isFetching}
                onClick={(e) => next(e.currentTarget, true)}
              >
                Load older attacks
              </Button>
            </div>
          )}
        </div>
      </Panel>
      {selected && (
        <InspectAttack attack={selected} onClose={() => inspect(null)} />
      )}
    </div>
  )
}
