'use client'

/**
 * On-demand member detail; fetches only while open. Upside is labelled an estimate and
 * roster_limited/insufficient verdicts render muted without a task.
 */

import { createPortal } from 'react-dom'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { Panel } from '@tacticus/ui-kit'
import { useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Check, AlertCircle, ExternalLink } from 'lucide-react'
import { dbClient } from '@/app/lib/db/client'
import {
  HeadlineVerdict,
  CompactVerdictRow,
  type HeroIconMap
} from './MemberDetailPanelVerdicts'
import type {
  MemberDetailResponse,
  MemberBossVerdict,
  MemberClassification
} from '@/app/lib/officer-briefing/types'

interface MemberDetailPanelProps {
  displayName: string
  guildCode: string
  season: string
  /** Context the list API already batched, so the detail API skips a per-member fetch. */
  rowContext?: {
    tokensAvailable: number | null
    tokenCapacity: number | null
    lastBattleSecondsAgo: number | null
    targetScore?: number | null
  } | null
}

function formatAgo(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

const ROSTER_STALE_MS = 24 * 60 * 60 * 1000

/** Only verdicts with a real recommendation (not roster_limited or insufficient_data). */
const ASSIGNABLE_CLASSIFICATIONS = new Set<MemberClassification>([
  'needs_support_wrong_team',
  'needs_support_correct_team'
])

function formatPct(value: number | null | undefined): string {
  if (value == null) return '—'
  const rounded = Math.round(value)
  return rounded >= 0 ? `+${rounded}%` : `−${Math.abs(rounded)}%`
}

function isRosterStale(rosterSyncedAt: string | null, nowMs: number): boolean {
  return (
    rosterSyncedAt == null ||
    nowMs - new Date(rosterSyncedAt).getTime() > ROSTER_STALE_MS
  )
}

class MemberReadError extends Error {
  constructor(readonly status: number) {
    super('Member details unavailable')
  }
}

export function MemberDetailPanel({
  displayName,
  guildCode,
  season,
  rowContext = null
}: MemberDetailPanelProps) {
  const queryClient = useQueryClient()

  const {
    data: current,
    error,
    isFetching,
    refetch
  } = useQuery({
    queryKey: ['officer-member-detail', guildCode, season, displayName],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ display_name: displayName })
      if (season) params.set('season', season)
      const res = await fetch(
        `/api/officer/member-detail?${params.toString()}`,
        { cache: 'no-store', signal }
      )
      if (!res.ok) throw new MemberReadError(res.status)
      const data = (await res.json()) as MemberDetailResponse
      return {
        data,
        rosterStale: isRosterStale(data.rosterSyncedAt, Date.now())
      }
    },
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  })
  const [copyStatus, setCopyStatus] = useState<
    'idle' | 'copying' | 'failed' | 'copied'
  >('idle')
  // Resets on member switch: the parent remounts via `key={selectedMember}`.
  const [assignState, setAssignState] = useState<
    'idle' | 'loading' | 'created' | 'already' | 'error'
  >('idle')
  const [assignError, setAssignError] = useState<string | null>(null)
  // "Mark reviewed" = assign (server re-derives) + acknowledge.
  const [reviewState, setReviewState] = useState<
    'idle' | 'loading' | 'done' | 'error'
  >('idle')
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null)
  const { data: heroIconRows = [] } = useQuery({
    queryKey: ['officer-hero-icon-map'],
    queryFn: async (): Promise<Array<{ name: string; icon: string }>> => {
      const supabase = dbClient()
      const { data } = await supabase
        .from('hero_mappings')
        .select('display_name, web_icon_url')
        .not('web_icon_url', 'is', null)
      return (data ?? [])
        .filter(
          (m): m is { display_name: string; web_icon_url: string } =>
            Boolean(m.display_name) && Boolean(m.web_icon_url)
        )
        .map((m) => ({ name: m.display_name, icon: m.web_icon_url }))
    },
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000
  })

  const iconMap = useMemo<HeroIconMap>(() => {
    const map = new Map<string, string>()
    for (const { name, icon } of heroIconRows) {
      map.set(name, icon)
      map.set(name.toLowerCase(), icon)
    }
    return map
  }, [heroIconRows])

  const invalidateCoachingTasks = () =>
    queryClient.invalidateQueries({
      queryKey: ['officer-coaching-tasks', guildCode, season]
    })

  async function handleCopy() {
    if (!noteDraft.trim()) return
    setCopyStatus('copying')
    try {
      await navigator.clipboard.writeText(noteDraft)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
      noteTextareaRef.current?.focus()
      noteTextareaRef.current?.select()
    }
  }

  /** The server re-derives the verdict and trusts only the identity key. */
  async function handleAssignTask(
    member: string,
    season: string,
    verdict: MemberBossVerdict
  ) {
    setAssignState('loading')
    setAssignError(null)
    try {
      const res = await fetch('/api/officer/coaching-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: member,
          bossType: verdict.bossType,
          encounterIndex: verdict.encounterId,
          raritySet: verdict.rarity,
          season
        })
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(body?.error ?? `Failed to assign task (${res.status})`)
      }
      const body = (await res.json()) as { alreadyOpen: boolean }
      setAssignState(body.alreadyOpen ? 'already' : 'created')
      await invalidateCoachingTasks()
    } catch (err) {
      setAssignState('error')
      setAssignError(
        err instanceof Error ? err.message : 'Failed to assign task'
      )
    }
  }

  async function handleMarkReviewed(
    member: string,
    season: string,
    verdict: MemberBossVerdict
  ) {
    setReviewState('loading')
    let taskChanged = false
    try {
      const postRes = await fetch('/api/officer/coaching-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: member,
          bossType: verdict.bossType,
          encounterIndex: verdict.encounterId,
          raritySet: verdict.rarity,
          season
        })
      })
      if (!postRes.ok) throw new Error(`assign failed (${postRes.status})`)
      const task = (await postRes.json()) as { id: string; status: string }
      taskChanged = true
      if (task.status === 'open') {
        const patchRes = await fetch(`/api/officer/coaching-tasks/${task.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'acknowledged' })
        })
        if (!patchRes.ok)
          throw new Error(`acknowledge failed (${patchRes.status})`)
      }
      setReviewState('done')
    } catch {
      setReviewState('error')
    } finally {
      if (taskChanged) await invalidateCoachingTasks()
    }
  }

  if (error) {
    const restricted =
      error instanceof MemberReadError &&
      (error.status === 403 || error.status === 401)
    return (
      <Panel>
        <div
          role="alert"
          className="flex items-center gap-2 text-sm text-primary-wh40k"
        >
          <AlertCircle
            className="size-4 shrink-0 text-(--danger)"
            aria-hidden
          />
          {restricted
            ? 'Officer access required'
            : 'Could not load details for ' + displayName + '.'}
        </div>
        {!restricted && (
          <button
            type="button"
            className="mt-2 min-h-11 rounded-lg border border-(--card-border) px-3 text-sm text-primary-wh40k hover:bg-(--hover-bg)"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? 'Loading…' : 'Retry member details'}
          </button>
        )}
      </Panel>
    )
  }

  if (!current)
    return (
      <Panel aria-busy="true">
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading details for {displayName}…
        </p>
        <div className="mt-2 h-36 rounded-lg bg-(--bg-secondary) motion-safe:animate-pulse" />
      </Panel>
    )

  const { data, rosterStale } = current
  const rosterUrl = `/player-stats?player=${encodeURIComponent(
    data.displayName
  )}&guild=${encodeURIComponent(data.guildCode)}&season=${encodeURIComponent(
    data.season
  )}`

  const others = data.headline
    ? data.verdicts.filter(
        (v) =>
          !(
            v.bossName === data.headline?.bossName &&
            v.encounterId === data.headline?.encounterId
          )
      )
    : data.verdicts

  return (
    <section
      className="rounded-xl border border-(--card-border) bg-(--card-bg) overflow-hidden [overflow-wrap:anywhere]"
      aria-label={`Member detail for ${data.displayName}`}
    >
      <header className="space-y-2 border-b border-(--card-border) p-(--kit-pad)">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h2 className="min-w-0 text-base font-bold text-primary-wh40k">
            {data.displayName}
          </h2>
          {rowContext?.targetScore != null && (
            <span className="text-sm font-bold tabular-nums text-primary-wh40k">
              {formatPct((rowContext.targetScore - 1) * 100)} vs target
            </span>
          )}
        </div>
        {(() => {
          const lastAgo =
            data.lastBattleSecondsAgo ?? rowContext?.lastBattleSecondsAgo
          const tokens = rowContext?.tokensAvailable
          const parts = [
            lastAgo != null ? 'Last battle ' + formatAgo(lastAgo) : null,
            tokens != null
              ? `${tokens}${rowContext?.tokenCapacity != null ? '/' + rowContext.tokenCapacity : ''} tokens`
              : null
          ].filter(Boolean)
          return parts.length ? (
            <p className="text-xs text-secondary-wh40k">{parts.join(' · ')}</p>
          ) : null
        })()}
        <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold">
          <a
            href={rosterUrl}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-1.5 text-primary-wh40k hover:bg-(--hover-bg)"
          >
            <ExternalLink className="size-3.5 shrink-0" aria-hidden /> Open
            roster
          </a>
          <button
            type="button"
            disabled={!data.coachingNote}
            onClick={() => {
              setCopyStatus('idle')
              setNoteDraft(data.coachingNote)
              setNoteOpen(true)
            }}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-1.5 text-primary-wh40k hover:bg-(--hover-bg) disabled:opacity-50"
          >
            <Copy className="size-3.5 shrink-0" aria-hidden />
            Copy coaching note
          </button>
          {data.headline &&
            ASSIGNABLE_CLASSIFICATIONS.has(data.headline.classification) && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleAssignTask(
                      data.displayName,
                      data.season,
                      data.headline!
                    )
                  }
                  disabled={
                    assignState === 'loading' ||
                    assignState === 'created' ||
                    assignState === 'already' ||
                    reviewState === 'loading' ||
                    reviewState === 'done'
                  }
                  className="min-h-11 rounded-lg border border-(--accent) px-1.5 text-primary-wh40k hover:bg-(--hover-bg) disabled:border-(--card-border) disabled:text-secondary-wh40k"
                >
                  {assignState === 'loading'
                    ? 'Assigning…'
                    : assignState === 'created'
                      ? 'Task assigned'
                      : reviewState === 'done'
                        ? 'Task acknowledged'
                        : assignState === 'already'
                          ? 'Already open'
                          : assignState === 'error'
                            ? 'Retry assign'
                            : 'Assign coaching task'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleMarkReviewed(
                      data.displayName,
                      data.season,
                      data.headline!
                    )
                  }
                  disabled={
                    assignState === 'loading' ||
                    reviewState === 'loading' ||
                    reviewState === 'done'
                  }
                  className="min-h-11 rounded-lg border border-(--card-border) px-1.5 text-primary-wh40k hover:bg-(--hover-bg) disabled:text-secondary-wh40k"
                >
                  {reviewState === 'loading'
                    ? 'Marking…'
                    : reviewState === 'done'
                      ? 'Reviewed'
                      : reviewState === 'error'
                        ? 'Retry mark reviewed'
                        : 'Mark reviewed'}
                </button>
              </>
            )}
        </div>
        <p role="status" className="sr-only">
          {reviewState === 'done'
            ? 'Review saved'
            : assignState === 'created'
              ? 'Task assigned'
              : assignState === 'already'
                ? 'Task already open'
                : ''}
        </p>
        {assignState === 'error' && assignError && (
          <p role="alert" className="text-sm text-primary-wh40k">
            {assignError}
          </p>
        )}
        {reviewState === 'error' && (
          <p role="alert" className="text-sm text-primary-wh40k">
            Could not confirm the review. Check the follow-up list before trying
            again.
          </p>
        )}
      </header>

      {noteOpen &&
        createPortal(
          <ModalShell
            size="md"
            ariaLabel={'Coaching note for ' + data.displayName}
            onClose={() => setNoteOpen(false)}
          >
            <h2 className="text-base font-semibold [overflow-wrap:anywhere]">
              Coaching note for {data.displayName}
            </h2>
            <label className="block text-sm text-secondary-wh40k">
              <span className="sr-only">Coaching note</span>
              <span aria-hidden="true">
                Edit your draft before copying. Nothing is sent.
              </span>
              <textarea
                ref={noteTextareaRef}
                rows={6}
                value={noteDraft}
                className="mt-2 block max-h-[42dvh] min-h-24 w-full rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 text-base text-primary-wh40k sm:text-sm"
                readOnly={copyStatus === 'copying'}
                onChange={(event) => {
                  setNoteDraft(event.target.value)
                  setCopyStatus('idle')
                }}
              />
            </label>
            {copyStatus === 'failed' && (
              <p role="alert" className="text-sm font-medium">
                Clipboard unavailable. Copy manually using the selected text.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteOpen(false)}
                className="min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-(--hover-bg)"
              >
                Close
              </button>
              <button
                type="button"
                disabled={copyStatus === 'copying' || !noteDraft.trim()}
                onClick={() => void handleCopy()}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 text-sm font-semibold text-on-cta-wh40k hover:filter-none disabled:opacity-60"
              >
                {copyStatus === 'copied' ? (
                  <Check className="size-4" aria-hidden />
                ) : (
                  <Copy className="size-4" aria-hidden />
                )}
                <span aria-live="polite">
                  {copyStatus === 'copied'
                    ? 'Copied'
                    : copyStatus === 'copying'
                      ? 'Copying…'
                      : 'Copy to clipboard'}
                </span>
              </button>
            </div>
          </ModalShell>,
          document.body
        )}
      <div className="space-y-3 p-(--kit-pad)">
        {rosterStale && (
          <p className="text-xs text-secondary-wh40k">
            Roster data may be out of date
            {data.rosterSyncedAt
              ? ` (last synced ${new Date(data.rosterSyncedAt).toLocaleDateString()})`
              : ' (never synced)'}
            .
          </p>
        )}

        {data.headline ? (
          <HeadlineVerdict
            verdict={data.headline}
            iconMap={iconMap}
            recentAttacks={data.recentAttacks ?? []}
          />
        ) : (
          <p className="text-xs text-secondary-wh40k">
            No verdict available for this member yet.
          </p>
        )}

        {others.length > 0 && (
          <div>
            <p className="mb-1 text-xs uppercase tracking-widest text-secondary-wh40k">
              Other bosses
            </p>
            <ul className="divide-y divide-[color-mix(in_srgb,var(--card-border)_40%,transparent)]">
              {others.map((v) => (
                <CompactVerdictRow
                  key={`${v.bossName}-${v.encounterId}`}
                  verdict={v}
                />
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color-mix(in_srgb,var(--card-border)_40%,transparent)] px-4 py-2 text-xs text-secondary-wh40k">
        <span>
          Estimates consider the boss, difficulty, upgrades and available teams.
        </span>
      </div>
    </section>
  )
}
