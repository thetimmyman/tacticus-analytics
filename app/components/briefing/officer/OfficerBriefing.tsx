'use client'

/**
 * Officer-only briefing. The expensive detail analysis runs only when a member is
 * selected; a 403 reads as "Officer access required".
 */

import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Panel, Stat, cn } from '@tacticus/ui-kit'
import { ShieldAlert, ArrowUpRight, ArrowLeft } from 'lucide-react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import {
  PeopleToReviewList,
  computeDisplayBuckets
} from '@/app/components/briefing/officer/PeopleToReviewList'
import { MemberDetailPanel } from '@/app/components/briefing/officer/MemberDetailPanel'
import { GuildPatterns } from '@/app/components/briefing/officer/GuildPatterns'
import { FollowUpsList } from '@/app/components/briefing/officer/FollowUpsList'
import {
  FilterChips,
  type BriefingFilter
} from '@/app/components/briefing/officer/FilterChips'
import type { OfficerBriefingResponse } from '@/app/lib/officer-briefing/types'

interface OfficerBriefingProps {
  season: string | null
  guildCode: string
}

class BriefingFetchError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'BriefingFetchError'
    this.status = status
  }
}

async function fetchBriefing(
  season: string | null
): Promise<OfficerBriefingResponse> {
  const params = new URLSearchParams()
  if (season) params.set('season', season)
  const qs = params.toString()
  const res = await fetch(`/api/officer/briefing${qs ? `?${qs}` : ''}`, {
    cache: 'no-store'
  })
  if (!res.ok) {
    throw new BriefingFetchError(
      res.status === 403
        ? 'Officer access required'
        : `Failed to load briefing (${res.status})`,
      res.status
    )
  }
  return (await res.json()) as OfficerBriefingResponse
}

/** "Magnus M1" → "Magnus": strips a trailing level/Prime N/number token. */
function bossNameFromLabel(label: string | null): string | null {
  if (!label) return null
  const trimmed = label.trim()
  const withoutPrime = trimmed.replace(/\s+Prime\s+\d+\s*$/i, '').trim()
  const withoutLevel = withoutPrime.replace(/\s+[ML]?\d+\s*$/i, '').trim()
  return withoutLevel || trimmed
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m`
  return 'now'
}

function RaidContextBanner({
  data,
  season
}: {
  data: OfficerBriefingResponse
  season: string | null
}) {
  const { context, counts } = data
  const bossName = bossNameFromLabel(context.activeBossLabel)
  const capped = context.membersCappingWithin12h ?? counts.tokenRisk
  return (
    <Panel aria-label="Current raid context">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 xl:grid-cols-[minmax(210px,1fr)_minmax(430px,2fr)_auto] xl:gap-x-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {bossName && (
            <div className="shrink-0">
              <BossPortrait
                bossName={bossName}
                size="medium"
                className="max-[380px]:size-11!"
                variant="icon"
                lazy={false}
              />
            </div>
          )}
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 className="text-sm font-bold text-primary-wh40k sm:text-base">
              {context.activeBossLabel ?? 'No active boss'}
              {context.activeBossHpPct != null && (
                <span className="ml-2 inline-block text-xs font-semibold tabular-nums text-primary-wh40k">
                  {context.activeBossHpPct}% HP
                </span>
              )}
            </h2>
            <p className="text-xs text-secondary-wh40k">
              <span
                className={context.openTargetsLabel ? 'max-sm:sr-only' : ''}
              >
                Season {context.season}
                {context.openTargetsLabel ? ' · ' : ''}
              </span>
              {context.openTargetsLabel && <>{context.openTargetsLabel} open</>}
            </p>
            {context.activeBossHpPct != null && (
              <div
                className="mt-1.5 h-1 max-w-56 overflow-hidden rounded-full bg-(--card-border)"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-(--accent)"
                  style={{
                    width:
                      Math.min(100, Math.max(0, context.activeBossHpPct)) + '%'
                  }}
                />
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-0.5 md:flex-row md:items-center md:gap-3 xl:order-last xl:flex-col xl:items-end xl:gap-0.5">
          {context.nextReviewSeconds != null && (
            <div className="text-xs text-secondary-wh40k">
              {context.nextReviewSeconds >= 60
                ? 'Review in ' + formatCountdown(context.nextReviewSeconds)
                : 'Review now'}
            </div>
          )}
          <a
            aria-label="Open raid plan"
            href={getHrefWithSeason('/boss-assignments', season)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-(--card-border) px-2 text-xs font-semibold text-primary-wh40k hover:border-(--accent) hover:bg-(--hover-bg)"
          >
            <span>
              <span className="max-sm:sr-only">Open </span>
              <span className="max-sm:capitalize">raid</span> plan
            </span>{' '}
            <ArrowUpRight className="size-3.5 text-(--accent)" aria-hidden />
          </a>
        </div>
        <div className="col-span-full grid grid-cols-2 gap-x-2 gap-y-1.5 border-t border-(--card-border) pt-2 min-[480px]:grid-cols-[repeat(auto-fit,minmax(100px,1fr))] xl:col-span-1 xl:border-l xl:border-t-0 xl:pt-0 xl:pl-5">
          {context.seasonOutlook && (
            <Stat
              size="sm"
              label="Season outlook"
              className="wrap-anywhere"
              value={[
                'Lap ' + context.seasonOutlook.lap,
                context.seasonOutlook.bossName
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          )}
          {context.capacityLeft != null && (
            <Stat
              size="sm"
              label="Capacity left"
              value={formatNumber(context.capacityLeft, 1)}
            />
          )}
          <Stat
            size="sm"
            label="Unassigned"
            value={
              context.unassignedAttacks != null
                ? formatNumber(context.unassignedAttacks, 0)
                : '—'
            }
          />
          <Stat
            size="sm"
            label={
              context.membersCappingWithin12h != null
                ? 'At cap in 12h'
                : 'Cap risk'
            }
            value={`${formatNumber(capped, 0)} ${capped === 1 ? 'member' : 'members'}`}
          />
        </div>
      </div>
    </Panel>
  )
}

function BriefingSkeleton() {
  return (
    <div
      className="space-y-(--kit-gap) motion-safe:animate-pulse"
      aria-busy="true"
      aria-label="Loading officer briefing"
    >
      <div className="h-36 rounded-xl bg-(--card-bg)" />
      <div className="h-11 rounded-lg bg-(--card-bg)" />
      <div className="h-64 rounded-xl bg-(--card-bg)" />
    </div>
  )
}

export default function OfficerBriefing({
  season,
  guildCode
}: OfficerBriefingProps) {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['officer-briefing', guildCode, season],
    queryFn: () => fetchBriefing(season),
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: (failureCount, err) => {
      // Auth/access failures will not fix themselves; do not retry.
      if (
        err instanceof BriefingFetchError &&
        (err.status === 403 || err.status === 401)
      ) {
        return false
      }
      return failureCount < 2
    }
  })

  if (isLoading) return <BriefingSkeleton />

  if (error) {
    const isAccess =
      error instanceof BriefingFetchError &&
      (error.status === 403 || error.status === 401)
    return (
      <Panel>
        <div
          role="alert"
          className="flex items-center gap-2 text-sm font-semibold text-primary-wh40k"
        >
          <ShieldAlert className="size-4 text-(--danger)" aria-hidden />
          {isAccess
            ? error.status === 401
              ? 'Sign in to view officer reports'
              : 'Officer access required'
            : 'Could not load the officer briefing'}
        </div>
        {isAccess ? (
          <p className="mt-1 text-sm text-secondary-wh40k">
            This view is available to guild officers.
          </p>
        ) : (
          <button
            type="button"
            className="mt-2 min-h-11 rounded-lg border border-(--card-border) px-3 text-sm text-primary-wh40k hover:bg-(--hover-bg)"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? 'Loading…' : 'Retry briefing'}
          </button>
        )}
      </Panel>
    )
  }

  return data ? (
    <ReviewWorkspace
      key={guildCode + ':' + data.context.season}
      season={season}
      guildCode={guildCode}
      data={data}
    />
  ) : null
}

function ReviewWorkspace({
  data,
  season,
  guildCode
}: OfficerBriefingProps & { data: OfficerBriefingResponse }) {
  const buckets = computeDisplayBuckets(
    data.needsReview,
    data.teamUpgrades,
    data.recognition
  )
  const [filter, setFilter] = useState<BriefingFilter>(() =>
    buckets.needsSupport.length
      ? 'needsSupport'
      : buckets.teamUpgrades.length
        ? 'teamUpgrades'
        : buckets.doingGreat.length
          ? 'doingGreat'
          : 'all'
  )
  const [selectedMember, setSelectedMember] = useState<string | null>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const memberButton = useRef<HTMLButtonElement | null>(null)
  const rows = buckets[filter]
  const selected = rows.find((row) => row.displayName === selectedMember)
  const activeName = selected?.displayName

  useEffect(() => {
    if (activeName) {
      const back = backButton.current
      if (!back) return
      back.focus({ preventScroll: true })
      const top = back.getBoundingClientRect().top
      if (
        window.innerWidth < 1024 ||
        top < 56 ||
        top > window.innerHeight * 0.55
      )
        back.scrollIntoView?.({ block: 'start' })
    } else if (memberButton.current) {
      memberButton.current.focus({ preventScroll: true })
      memberButton.current.scrollIntoView?.({ block: 'nearest' })
      memberButton.current = null
    }
  }, [activeName])

  return (
    <div className="space-y-(--kit-gap)" data-testid="officer-briefing">
      <RaidContextBanner data={data} season={season} />
      <div className={cn(selected && 'max-lg:hidden')}>
        <FilterChips
          active={filter}
          buckets={buckets}
          onChange={(next) => {
            if (next === filter) return
            memberButton.current = null
            setSelectedMember(null)
            setFilter(next)
          }}
        />
      </div>
      <div className="grid items-start gap-(--kit-gap) lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div
          className={cn(
            'min-w-0 lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto',
            selected && 'max-lg:hidden'
          )}
        >
          <PeopleToReviewList
            rows={rows}
            filter={filter}
            selectedMember={activeName ?? null}
            onSelectMember={(name, button) => {
              memberButton.current = button
              setSelectedMember(activeName === name ? null : name)
            }}
          />
        </div>
        <div className="min-w-0 space-y-(--kit-gap)">
          {selected && (
            <div
              className="space-y-1 min-h-[calc(100dvh-5rem)]"
              onKeyDown={(event) => {
                if (
                  event.key === 'Escape' &&
                  !event.defaultPrevented &&
                  !(event.target as HTMLElement).closest('[role="dialog"]')
                ) {
                  event.preventDefault()
                  setSelectedMember(null)
                }
              }}
            >
              <button
                type="button"
                ref={backButton}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
                onClick={() => setSelectedMember(null)}
              >
                <ArrowLeft className="size-4" aria-hidden /> Back to members
              </button>
              <MemberDetailPanel
                key={selected.displayName}
                displayName={selected.displayName}
                guildCode={guildCode}
                season={data.context.season}
                rowContext={{
                  tokensAvailable: selected.tokensAvailable ?? null,
                  tokenCapacity: selected.tokenCapacity ?? null,
                  lastBattleSecondsAgo: selected.lastBattleSecondsAgo ?? null,
                  targetScore: selected.targetScore ?? null
                }}
              />
            </div>
          )}
          <GuildPatterns patterns={data.patterns ?? []} />
          <FollowUpsList guildCode={guildCode} season={data.context.season} />
        </div>
      </div>
    </div>
  )
}
