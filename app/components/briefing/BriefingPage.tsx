'use client'

/** Member Command Briefing (/home). */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Clock3 } from 'lucide-react'
import { SegmentedToggle } from '@tacticus/ui-kit/SegmentedToggle'
import { PageHeader } from '@tacticus/ui-kit/PageHeader'
import type { UserRole } from '@tacticus/app-core/types'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { type NewsItem } from '@/app/lib/briefing/announcement'
import { deriveNextMove } from '@/app/lib/briefing/derive-next-move'
import type { NextMoveAlternative, PrimeTarget } from '@/app/lib/briefing/types'
import type {
  LandingPageBossOverview,
  TokenData
} from '@/app/lib/dashboard/home-summary-types'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'
import type { SinceLastVisit } from '@/app/lib/briefing/load-since-last-visit'
import type { MemberBossPerformance } from '@/app/lib/briefing/load-member-boss-performance'
import TokenAvailabilityWithBoundary from '@/app/components/TokenAvailabilityWithBoundary'
import { useTokenAlertNudge } from '@/app/components/token-usage/hooks/useTokenAlertNudge'
import {
  TOKEN_ALERT_NUDGE_ID,
  withTokenAlertSlide
} from '@/app/components/token-usage/token-alert-nudge-content'
import YourNextMoveCard from './YourNextMoveCard'
import PrimeTargetsCard from './PrimeTargetsCard'
import SeasonOutlookCard from './SeasonOutlookCard'
import BossPerformanceTable from './BossPerformanceTable'
import AnnouncementSlot from './AnnouncementSlot'
import SinceLastVisitStrip from './SinceLastVisitStrip'
import OfficerBriefing from './officer/OfficerBriefing'
import ReadinessStrip from './ReadinessStrip'
import { buildReadinessFigures } from '@/app/lib/briefing/readiness-figures'

interface BriefingPageProps {
  profile: {
    role: UserRole
    guild_code: string
    display_name?: string
    player_id?: string
  }
  seasonNumber?: string
  guildName?: string
  currentBoss?: LandingPageBossOverview
  tokenData?: TokenData
  newsItems?: NewsItem[]
  forecast: SeasonForecastEnvelope | null
  /** Server-loaded next-move signals (warding, per-bomb damage, Herald bomb flags). */
  nextMoveSignals?: {
    mainWarded: boolean | null
    bombDamagePerBomb?: number | null
    bombRangeEncounterIds?: number[] | null
    guildBombsAvailable?: number | null
  }
  nextMoveEconomy?: {
    currentBossValue: number | null
    alternatives: NextMoveAlternative[]
  }
  /**
   * Live primes to clear before the (warded) main. `undefined` = unknown (legacy
   * fallback); `[]` = none live (main not warded); `[...]` = clear these first.
   */
  primeTargets?: PrimeTarget[]
  sinceLastVisit?: SinceLastVisit
  canSeeOfficerView?: boolean
  bossPerformance?: MemberBossPerformance
  seasonOutlook?: SeasonOutlookProjection | null
  /** Seeds TokenAvailability, which self-fetches the full set. */
  hasPlayerApiKey?: boolean
  /** Ranks from the home summary; `undefined` when the summary did not load. */
  standing?: { guildRank: number | null; playerRank: number | null }
}

const DISMISSIBLE_ANNOUNCEMENT_IDS: readonly string[] = [TOKEN_ALERT_NUDGE_ID]

function isOfficerRole(role: UserRole): boolean {
  const r = String(role).toLowerCase()
  return r === 'officer' || r === 'leader' || r === 'admin'
}

// The home summary may prefix the stage on the display label. The
// recommendation and prime rows already show it as a separate field.
function withoutStage<T extends { displayName: string; levelCode: string }>(
  boss: T
): T {
  const prefix = boss.levelCode + ' '
  const name = boss.displayName.startsWith(prefix)
    ? boss.displayName.slice(prefix.length).trim()
    : ''
  return name ? { ...boss, displayName: name } : boss
}

function formatTimeRemaining(seconds: number): string {
  if (seconds <= 0) return 'Season ended'
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  if (days > 0) return `${days}d ${hours}h`
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  return minutes ? `${minutes}m` : '<1m'
}

export default function BriefingPage({
  profile,
  seasonNumber,
  guildName,
  currentBoss,
  tokenData,
  newsItems,
  forecast,
  nextMoveSignals,
  nextMoveEconomy,
  primeTargets: receivedPrimes,
  sinceLastVisit,
  canSeeOfficerView = false,
  bossPerformance,
  seasonOutlook,
  hasPlayerApiKey,
  standing
}: BriefingPageProps) {
  const hasMounted = useHasMounted()
  const primeTargets = useMemo(
    () => receivedPrimes?.map(withoutStage),
    [receivedPrimes]
  )
  const season = seasonNumber ?? null
  const isOfficer = isOfficerRole(profile.role)
  const playerName = profile.display_name?.trim() || 'Commander'
  const rankLabel = profile.role
    ? String(profile.role).charAt(0).toUpperCase() +
      String(profile.role).slice(1).toLowerCase()
    : null

  // Live raid/bomb counts from TokenAvailability override the stale server snapshot.
  const [liveGuildRaid, setLiveGuildRaid] = useState<{
    current: number
    max: number
    nextInSeconds: number | null
  } | null>(null)
  const [liveBombs, setLiveBombs] = useState<{
    current: number
    max: number
    nextInSeconds: number | null
  } | null>(null)
  const onLiveTokens = useCallback(
    (
      guildRaid: { current: number; max: number; nextInSeconds: number | null },
      bomb?: {
        current: number
        max: number
        nextInSeconds: number | null
      } | null
    ) => {
      setLiveGuildRaid(guildRaid)
      if (bomb) setLiveBombs(bomb)
    },
    []
  )

  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const officerView = Boolean(
    canSeeOfficerView && searchParams.get('view') === 'officer'
  )

  const setView = useCallback(
    (view: 'member' | 'officer') => {
      const params = new URLSearchParams(searchParams.toString())
      if (view === 'officer') params.set('view', 'officer')
      else params.delete('view')
      const qs = params.toString()
      router.push(qs ? `${pathname}?${qs}` : pathname)
    },
    [pathname, router, searchParams]
  )

  const move = useMemo(
    () =>
      deriveNextMove({
        hasClaimedProfile: Boolean(profile.player_id),
        mainBoss: currentBoss
          ? {
              name: currentBoss.name,
              displayName: withoutStage(currentBoss).displayName,
              levelCode: currentBoss.levelCode,
              encounterId: currentBoss.encounterId,
              hpPercentage: currentBoss.hpPercentage,
              remainingHp: currentBoss.remainingHp
            }
          : null,
        tokens:
          (liveGuildRaid ?? tokenData?.guildRaid)
            ? {
                current: (liveGuildRaid ?? tokenData!.guildRaid!).current,
                max: (liveGuildRaid ?? tokenData!.guildRaid!).max,
                nextInSeconds: (liveGuildRaid ?? tokenData!.guildRaid!)
                  .nextInSeconds
              }
            : null,
        // Bomb-range inputs; when missing, bomb logic is skipped.
        bombs: liveBombs ?? tokenData?.bombs ?? null,
        bombDamagePerBomb: nextMoveSignals?.bombDamagePerBomb ?? null,
        bombRangeEncounterIds: nextMoveSignals?.bombRangeEncounterIds ?? null,
        guildBombsAvailable: nextMoveSignals?.guildBombsAvailable ?? null,
        // Warding is the only hard suppressor; missing values degrade to `unknown`.
        mainWarded: nextMoveSignals?.mainWarded ?? null,
        // Live primes steer toward the primes; `undefined` falls back to mainWarded.
        primeTargets,
        currentBossValue: nextMoveEconomy?.currentBossValue ?? null,
        alternatives: nextMoveEconomy?.alternatives ?? [],
        encounterHref: getHrefWithSeason('/boss-playbooks', season)
      }),
    [
      profile.player_id,
      currentBoss,
      tokenData,
      season,
      nextMoveSignals,
      nextMoveEconomy,
      primeTargets,
      liveGuildRaid,
      liveBombs
    ]
  )

  // Token-alert nudge slide (self-gating); off in the officer view, which has no rail.
  const {
    eligible: tokenAlertNudgeEligible,
    linked: tokenAlertNudgeLinked,
    dismissed: tokenAlertNudgeDismissed,
    dismiss: dismissTokenAlertNudge
  } = useTokenAlertNudge({ enabled: !officerView })

  const announcements = useMemo(
    () =>
      withTokenAlertSlide(newsItems, {
        eligible: tokenAlertNudgeEligible,
        linked: tokenAlertNudgeLinked,
        dismissed: tokenAlertNudgeDismissed
      }),
    [
      newsItems,
      tokenAlertNudgeEligible,
      tokenAlertNudgeLinked,
      tokenAlertNudgeDismissed
    ]
  )

  const onDismissAnnouncement = useCallback(
    (id: string) => {
      if (id === TOKEN_ALERT_NUDGE_ID) dismissTokenAlertNudge()
    },
    [dismissTokenAlertNudge]
  )

  // The live token read has no failure signal here; give up on "loading" after a while.
  const [liveTokensTimedOut, setLiveTokensTimedOut] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLiveTokensTimedOut(true), 12_000)
    return () => clearTimeout(timer)
  }, [])

  const readinessFigures = useMemo(
    () =>
      buildReadinessFigures({
        liveGuildRaid,
        liveBombs,
        liveTokensTimedOut,
        snapshotGuildRaid: tokenData?.guildRaid,
        snapshotBombs: tokenData?.bombs,
        hasPlayerApiKey: Boolean(hasPlayerApiKey),
        summaryLoaded: standing !== undefined,
        boss: currentBoss
          ? {
              displayName: currentBoss.displayName,
              hpPercentage: currentBoss.hpPercentage,
              loop: currentBoss.loop
            }
          : undefined,
        guildRank: standing?.guildRank,
        playerRank: standing?.playerRank
      }),
    [
      liveGuildRaid,
      liveBombs,
      liveTokensTimedOut,
      tokenData,
      hasPlayerApiKey,
      standing,
      currentBoss
    ]
  )

  // The live envelope takes precedence over the cached rotation forecast.
  const secondsLeft =
    forecast?.season.seconds_remaining ?? seasonOutlook?.secondsRemaining
  const seasonEnds =
    hasMounted && secondsLeft != null ? formatTimeRemaining(secondsLeft) : null

  return (
    <div className="min-w-0 space-y-(--kit-gap)">
      <PageHeader
        title={
          <>
            <span>
              {officerView ? 'Officer intelligence' : 'Daily briefing'}
            </span>
            {guildName && <span className="sr-only">{` — ${guildName}`}</span>}
          </>
        }
        description={
          <span className="block wrap-anywhere">
            {guildName && (
              <>
                <span>{guildName}</span>
                <span aria-hidden="true" className="opacity-60">
                  {'\u00A0· '}
                </span>
              </>
            )}
            <span className="font-semibold text-primary-wh40k">
              {playerName}
            </span>
            {rankLabel && (
              <>
                <span aria-hidden="true" className="opacity-60">
                  {'\u00A0· '}
                </span>
                <span>{rankLabel}</span>
              </>
            )}
          </span>
        }
        meta={
          seasonEnds && (
            <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-secondary-wh40k">
              <Clock3 aria-hidden="true" size={14} />
              {secondsLeft != null && secondsLeft > 0
                ? `${seasonEnds} left`
                : seasonEnds}
            </span>
          )
        }
        actions={
          canSeeOfficerView && (
            <SegmentedToggle<'member' | 'officer'>
              label="Briefing view"
              semantics="tab"
              idPrefix="briefing-tab"
              className="w-full sm:w-auto sm:min-w-60 [&>button]:min-h-11 [&>button]:text-sm"
              options={[
                {
                  value: 'member',
                  label: 'My briefing',
                  controls: 'member-briefing'
                },
                {
                  value: 'officer',
                  label: 'Officer view',
                  controls: 'officer-briefing'
                }
              ]}
              value={officerView ? 'officer' : 'member'}
              onChange={setView}
            />
          )
        }
      />

      {canSeeOfficerView && (
        <div
          id="officer-briefing"
          role="tabpanel"
          aria-labelledby="briefing-tab-officer"
          hidden={!officerView}
        >
          {officerView && (
            <OfficerBriefing season={season} guildCode={profile.guild_code} />
          )}
        </div>
      )}
      <div
        id={canSeeOfficerView ? 'member-briefing' : undefined}
        role={canSeeOfficerView ? 'tabpanel' : undefined}
        aria-labelledby={canSeeOfficerView ? 'briefing-tab-member' : undefined}
        hidden={officerView}
        className="space-y-(--kit-gap)"
      >
        {!officerView && (
          <>
            <ReadinessStrip figures={readinessFigures} season={season} />

            {/* Keep both columns shrinkable when a boss name wraps. */}
            <div className="grid grid-cols-1 gap-(--kit-gap) xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <YourNextMoveCard move={move} />
              <SeasonOutlookCard
                forecast={forecast}
                outlook={seasonOutlook ?? null}
                isOfficer={isOfficer}
                guildCode={profile.guild_code}
              />
            </div>

            <TokenAvailabilityWithBoundary
              guildRaidTokens={tokenData?.guildRaid}
              bombTokens={tokenData?.bombs}
              hasPlayerApiKey={hasPlayerApiKey}
              onLiveTokens={onLiveTokens}
            />

            {announcements.length > 0 && (
              <AnnouncementSlot
                items={announcements}
                dismissibleIds={DISMISSIBLE_ANNOUNCEMENT_IDS}
                onDismissItem={onDismissAnnouncement}
              />
            )}

            {sinceLastVisit && sinceLastVisit.deltas.length > 0 && (
              <SinceLastVisitStrip
                deltas={sinceLastVisit.deltas}
                snapshotAtIso={sinceLastVisit.snapshotAtIso}
              />
            )}

            {primeTargets && primeTargets.length > 0 && (
              <PrimeTargetsCard targets={primeTargets} />
            )}

            {bossPerformance && (
              <BossPerformanceTable
                data={bossPerformance}
                seasonNumber={season}
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
