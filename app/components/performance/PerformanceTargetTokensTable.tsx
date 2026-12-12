'use client'

import { useMemo, useId } from 'react'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { TargetEditor } from './TargetEditor'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { formatEncounterLabel } from '@/app/lib/format/encounter-label'
import { formatNumber } from '@/app/lib/utils/number-format'
import { TARGET_TOKENS_ENDPOINT } from '@/app/lib/boss-ops/persist-target-token'
import { asEncounterId } from '@/app/lib/boss-ops/identity'

/**
 * "Target Tokens by Boss" under Target Weighting: one row per rotation boss/prime with
 * the officer target (`boss_target_tokens`, shared with Boss Playbooks).
 */

interface TargetRow {
  boss_name: string
  rarity: 'Legendary' | 'Mythic'
  set: number
  encounter_id: number
  target_tokens: number
  source: 'historical_seed' | 'officer_manual'
  seeded_from_seasons: string | null
  notes: string | null
  skip: boolean
}

interface TargetsResponse {
  rows: TargetRow[]
}

interface SlotEntry {
  boss_type: string
  boss_name: string
  rarity: string
  set: number
  encounter_id: number
}

interface ScheduleResponse {
  current: { config_id: string; season_number: number; slots: SlotEntry[] }
  upcoming: { config_id: string; season_number: number; slots: SlotEntry[] }
  all: { slots: SlotEntry[]; config_ids: string[] }
}

/** Read-only /rotation-stats inputs behind `expected tokens ≈ bossHp / avgDamagePerHit`. */
interface RotationStatEntry {
  bossHp: number | null
  avgDamagePerHit: number | null
  avgTokensPerLoop: number | null
  tokensLastLoop: number | null
}

interface RotationStatsResponse {
  stats: Record<string, RotationStatEntry>
}

interface MergedRow {
  boss_type: string
  display_name: string
  rarity: 'Legendary' | 'Mythic'
  set: number
  encounter_id: number
  target: TargetRow | null
  stats: RotationStatEntry | null
}

const ROTATION_STATS_ENDPOINT =
  '/api/boss-assignments/target-tokens/rotation-stats'

function levelLabel(rarity: string, set: number) {
  return `${rarity === 'Mythic' ? 'M' : 'L'}${set}`
}

/** Compact K/M/B; "—" when the guild has not fought this slot this rotation. */
function formatStatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value))
    return '—'
  return formatNumber(value, { style: 'compact' })
}

function formatTokenStat(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value))
    return '—'
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

const encounterLabel = (eid: number) => formatEncounterLabel(eid, 'plain')

function isNoneAvailable(target: TargetRow | null): boolean {
  return (
    !!target &&
    target.source === 'historical_seed' &&
    (target.seeded_from_seasons ?? '').toLowerCase().includes('none available')
  )
}

function isOfficerSkip(target: TargetRow | null): boolean {
  return !!target && target.skip === true && !isNoneAvailable(target)
}

export function PerformanceTargetTokensTable({
  guildCode,
  canManage,
  selectedSeason,
  showPrimes = true,
  onShowPrimesChange
}: {
  guildCode: string
  canManage: boolean
  /** Targets apply to the current rotation only; a historical season shows a note instead. */
  selectedSeason?: string
  /** Page-level primes toggle, so one control governs score, heatmap and table. */
  showPrimes?: boolean
  onShowPrimesChange?: (next: boolean) => void
}) {
  const queryClient = useQueryClient()

  // Same query keys as TargetsClient so edits invalidate both surfaces.
  const scheduleQuery = useQuery<ScheduleResponse>({
    queryKey: ['target-tokens-schedule'] as const,
    queryFn: async () => {
      const res = await fetch('/api/boss-assignments/target-tokens/schedule')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    },
    staleTime: 10 * 60_000
  })

  // Season-scoped: unscoped, the GET returns both the '' and season rows and
  // `targetByKey` would pick one arbitrarily. Gated on the schedule for that reason.
  const currentRotationSeason = scheduleQuery.data?.current.season_number
  const currentSeasonParam =
    currentRotationSeason != null ? String(currentRotationSeason) : null

  const targetsQuery = useQuery<TargetsResponse>({
    queryKey: ['boss-target-tokens', guildCode, currentSeasonParam] as const,
    queryFn: async () => {
      const res = await fetch(
        `${TARGET_TOKENS_ENDPOINT}?guild_code=${encodeURIComponent(guildCode)}&season=${encodeURIComponent(currentSeasonParam as string)}`
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    },
    enabled: !!guildCode && currentSeasonParam != null,
    staleTime: 60_000
  })

  // Non-essential aids: a failure leaves those columns blank instead of blocking.
  const rotationStatsQuery = useQuery<RotationStatsResponse>({
    queryKey: ['boss-rotation-stats', guildCode, currentSeasonParam] as const,
    queryFn: async () => {
      const res = await fetch(
        `${ROTATION_STATS_ENDPOINT}?guild_code=${encodeURIComponent(guildCode)}&season=${encodeURIComponent(currentSeasonParam as string)}`
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    },
    enabled: !!guildCode && currentSeasonParam != null,
    staleTime: 5 * 60_000
  })

  const currentSlots = scheduleQuery.data?.current.slots
  const targetRows = targetsQuery.data?.rows
  const rotationStats = rotationStatsQuery.data?.stats

  const rows = useMemo((): MergedRow[] => {
    const slots = currentSlots ?? []
    const targetByKey = new Map<string, TargetRow>()
    ;(targetRows ?? []).forEach((r) => {
      targetByKey.set(
        `${r.boss_name}__${r.rarity}__${r.set}__${r.encounter_id}`,
        r
      )
    })

    return slots
      .filter((s) => s.rarity === 'Legendary' || s.rarity === 'Mythic')
      .map<MergedRow>((slot) => {
        const rarity = slot.rarity as 'Legendary' | 'Mythic'
        const key = `${slot.boss_type}__${rarity}__${slot.set}__${slot.encounter_id}`
        return {
          boss_type: slot.boss_type,
          display_name: slot.boss_name,
          rarity,
          set: slot.set,
          encounter_id: slot.encounter_id,
          target: targetByKey.get(key) ?? null,
          stats: rotationStats?.[key] ?? null
        }
      })
      .sort((a, b) => {
        const ra = a.rarity === 'Legendary' ? 0 : 1
        const rb = b.rarity === 'Legendary' ? 0 : 1
        return ra - rb || a.set - b.set || a.encounter_id - b.encounter_id
      })
  }, [currentSlots, targetRows, rotationStats])

  const visibleRows = useMemo(
    () => rows.filter((r) => showPrimes || r.encounter_id === 0),
    [rows, showPrimes]
  )

  const invalidate = async () => {
    const refreshed = queryClient.invalidateQueries({
      queryKey: ['boss-target-tokens', guildCode]
    })
    // The target-weighted chart and heatmap use these as their denominator; refresh them.
    void queryClient.invalidateQueries({
      queryKey: ['target-weighted-token-performance']
    })
    await refreshed
  }

  const loading = scheduleQuery.isLoading || targetsQuery.isLoading
  const errored = scheduleQuery.isError || targetsQuery.isError
  const seasonNumber = scheduleQuery.data?.current.season_number
  const viewingNonCurrentSeason =
    selectedSeason != null &&
    seasonNumber != null &&
    Number(selectedSeason) !== seasonNumber

  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="@container rounded-xl border border-(--card-border) bg-(--card-bg) text-primary-wh40k"
    >
      <header className="flex flex-wrap justify-between gap-x-4 gap-y-1 p-(--kit-pad)">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-lg font-semibold" id={headingId}>
            {seasonNumber && (
              <span className="block text-xs font-semibold text-accent-wh40k">
                Season {seasonNumber}
              </span>
            )}
            Target tokens by boss
          </h2>
          <p className="mt-1 text-sm text-secondary-wh40k">
            {canManage
              ? 'Save each target separately. Changes also appear in '
              : 'Set by your guild’s officers in '}
            <Link href="/boss-assignments/targets" className="underline">
              Targets
            </Link>{' '}
            and{' '}
            <Link href="/boss-playbooks" className="underline">
              Boss Playbooks
            </Link>
            .
          </p>
        </div>
        {onShowPrimesChange ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 self-center rounded-lg text-sm font-semibold">
            <input
              type="checkbox"
              className="size-4 accent-(--accent)"
              checked={showPrimes}
              onChange={(e) => onShowPrimesChange(e.target.checked)}
            />
            Primes
          </label>
        ) : (
          !showPrimes && (
            <span className="text-sm text-secondary-wh40k">
              Primes hidden by report filters
            </span>
          )
        )}
      </header>
      {viewingNonCurrentSeason ? (
        <p className={feedback}>
          These targets apply to the current rotation. The Season{' '}
          {selectedSeason} report uses its own results.
        </p>
      ) : errored ? (
        <div role="alert" className={feedback}>
          Couldn’t load{' '}
          {scheduleQuery.isError ? 'the current rotation' : 'guild targets'}.
          <button
            type="button"
            className={retry}
            onClick={() => {
              if (scheduleQuery.isError) void scheduleQuery.refetch()
              if (targetsQuery.isError) void targetsQuery.refetch()
            }}
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <p role="status" className={feedback}>
          Loading targets…
        </p>
      ) : !currentSeasonParam || visibleRows.length === 0 ? (
        <p className={feedback}>No matching bosses in the current rotation.</p>
      ) : (
        <>
          {rotationStatsQuery.isError && (
            <div role="status" className={feedback}>
              Rotation stats unavailable. You can still view targets.
              <button
                type="button"
                className={retry}
                onClick={() => void rotationStatsQuery.refetch()}
              >
                Retry stats
              </button>
            </div>
          )}
          <ul className="divide-y divide-(--card-border) border-t border-(--card-border)">
            {visibleRows.map((row) => (
              <Allocation
                row={row}
                canManage={canManage}
                guildCode={guildCode}
                season={currentSeasonParam}
                onSaved={invalidate}
                key={[
                  guildCode,
                  currentSeasonParam,
                  row.boss_type,
                  row.rarity,
                  row.set,
                  row.encounter_id
                ].join(':')}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

const feedback =
  'border-t border-(--card-border) p-(--kit-pad) text-sm text-secondary-wh40k'
const retry =
  'min-h-11 rounded-lg px-3 font-semibold text-primary-wh40k underline'
function Allocation({
  row,
  canManage,
  guildCode,
  season,
  onSaved
}: {
  row: MergedRow
  canManage: boolean
  guildCode: string
  season: string
  onSaved: () => Promise<void>
}) {
  const { target, stats } = row
  const none = isNoneAvailable(target)
  const skipped = isOfficerSkip(target)
  const value = none ? null : (target?.target_tokens ?? null)
  const name = getBossDisplayName(row.display_name)
  const tier = levelLabel(row.rarity, row.set)
  const encounter = encounterLabel(row.encounter_id)
  const source = none
    ? 'No history'
    : skipped
      ? 'Skipped'
      : !target
        ? 'Unset'
        : target.source === 'officer_manual'
          ? 'Manual'
          : target.seeded_from_seasons
            ? 'Seeded from ' + target.seeded_from_seasons
            : 'Seeded'
  const metrics = [
    ['Boss HP', formatStatCompact(stats?.bossHp)],
    ['Avg. hit', formatStatCompact(stats?.avgDamagePerHit)],
    ['Avg. cost', formatTokenStat(stats?.avgTokensPerLoop)],
    ['Last loop', formatTokenStat(stats?.tokensLastLoop)]
  ]
  return (
    <li className="grid min-w-0 items-center gap-2 p-(--kit-pad) hover:bg-(--hover-bg) @xl:grid-cols-[minmax(0,1fr)_14rem] @xl:gap-x-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_14rem]">
      <div className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden className="shrink-0">
          <BossPortrait
            bossName={row.display_name}
            lookupName={row.boss_type}
            size="small"
            variant="thumbnail"
          />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold wrap-anywhere">{name}</h3>
          <p className="text-xs text-secondary-wh40k wrap-anywhere">
            {tier} · {encounter} · {source}
          </p>
        </div>
      </div>
      <dl className="grid min-w-0 grid-cols-4 items-end gap-1 @xl:col-start-1 @4xl:col-start-auto">
        {metrics.map(([label, metric]) => (
          <div key={label}>
            <dt className="text-xs leading-tight text-secondary-wh40k">
              {label}
            </dt>
            <dd className="text-sm font-semibold tabular-nums wrap-anywhere">
              {metric}
            </dd>
          </div>
        ))}
      </dl>
      <div className="min-w-0 @xl:col-start-2 @xl:row-span-2 @xl:row-start-1 @4xl:col-start-auto @4xl:row-span-1 @4xl:row-start-auto">
        {canManage ? (
          <TargetEditor
            label={name + ' ' + tier + ' ' + encounter}
            value={value}
            target={{
              guildCode,
              seasonNumber: season,
              bossType: row.boss_type,
              rarity: row.rarity,
              set: row.set,
              encounterId: asEncounterId(row.encounter_id)
            }}
            onSaved={onSaved}
          />
        ) : (
          <p className="flex items-baseline gap-2 text-sm text-secondary-wh40k @xl:justify-end">
            Target tokens{' '}
            <strong className="text-base text-primary-wh40k tabular-nums">
              {skipped ? 'Skipped' : (value ?? '—')}
            </strong>
          </p>
        )}
        {canManage && target?.skip && (
          <p className="mt-1 text-xs text-secondary-wh40k">
            Saving a value keeps this prime skipped.
          </p>
        )}
      </div>
    </li>
  )
}
