'use client'

import { useEffect, useRef, useState } from 'react'
import { EmptyState, Panel, SegmentedToggle } from '@tacticus/ui-kit'
import { RefreshCw } from 'lucide-react'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  CLAIM_TIERS,
  CLAIM_TIER_LABEL,
  slotKey,
  slotLabel,
  type ClaimSlot,
  type SeasonStartBoard,
  type SeasonStartClaim
} from '@/app/lib/season-start/claims'
import { OpeningBoss, actionClass } from './OpeningBoss'
import { MemberChoice } from './MemberChoice'

export interface SeasonStartBoardViewProps {
  board: SeasonStartBoard
  busy?: boolean
  error?: string | null
  stale?: boolean
  refreshing?: boolean
  onClaim: (slot: ClaimSlot, playerId?: string) => void
  onRelease: (playerId?: string) => void
  onRefresh?: () => void
}

type Filter = 'all' | 'open' | 'taken'
type Review = { season: number; slot: ClaimSlot; claim?: SeasonStartClaim }

function currentReview(board: SeasonStartBoard, review: Review) {
  const key = slotKey(review.slot)
  return (
    board.canManage &&
    board.season === review.season &&
    board.slots.some(
      (slot) => slotKey(slot) === key && slot.bossName === review.slot.bossName
    ) &&
    board.claims.find((claim) => slotKey(claim) === key)?.playerId ===
      review.claim?.playerId
  )
}

export default function SeasonStartBoardView({
  board,
  busy = false,
  error,
  stale = false,
  refreshing = false,
  onClaim,
  onRelease,
  onRefresh
}: SeasonStartBoardViewProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [review, setReview] = useState<Review | null>(null)
  const [changed, setChanged] = useState(false)
  const rows = useRef(new Map<string, HTMLLIElement>())
  const header = useRef<HTMLHeadingElement>(null)
  const notice = useRef<HTMLDivElement>(null)
  const pending = useRef<string | null>(null)
  const byKey = new Map(board.claims.map((c) => [slotKey(c), c]))
  const mine = board.claims.find((c) => c.playerId === board.me)
  const myBoss =
    mine && board.slots.find((slot) => slotKey(mine) === slotKey(slot))
  const occupied = new Set(board.claims.map((claim) => claim.playerId))
  const available = board.roster
    .filter(
      (member) => member.playerId !== board.me && !occupied.has(member.playerId)
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  const blocked = busy || stale
  const invalid = review && (blocked || !currentReview(board, review))
  // A background poll can replace a claim while a confirmation is open.
  // Retire the draft permanently, even if the slot later opens up again.
  if (invalid) {
    setReview(null)
    setChanged(true)
  }

  useEffect(() => {
    if (changed) notice.current?.focus()
  }, [changed])

  useEffect(() => {
    if (busy) return
    if (error || changed || stale) {
      if (pending.current) notice.current?.focus()
    } else if (pending.current) {
      const target = rows.current.get(pending.current) ?? header.current
      target?.focus()
    }
    pending.current = null
  }, [board, busy, changed, error, stale])

  const begin = (slot: ClaimSlot, claim?: SeasonStartClaim) => {
    setChanged(false)
    setReview({ season: board.season, slot, claim })
  }
  const finish = (slot: ClaimSlot | SeasonStartClaim, save: () => void) => {
    setReview(null)
    setChanged(false)
    pending.current = slotKey(slot)
    save()
  }

  const all = board.slots.length
  const taken = board.slots.filter((slot) => byKey.has(slotKey(slot))).length
  const open = all - taken
  const filtered = board.slots.filter(
    (slot) =>
      filter === 'all' || (filter === 'taken') === byKey.has(slotKey(slot))
  )

  return (
    <div className="@container/opening min-w-0 space-y-(--kit-gap)">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-55 items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              ref={header}
              tabIndex={-1}
              className="text-lg font-bold tracking-tight text-primary-wh40k"
            >
              Season {board.season} opening bosses
            </h2>
            <p
              className="text-xs leading-relaxed text-secondary-wh40k"
              role="status"
            >
              {busy
                ? 'Saving…'
                : !board.me
                  ? 'You’re not on this guild’s roster.'
                  : mine
                    ? 'Release your boss before picking another.'
                    : all === 0
                      ? 'Waiting for the lineup.'
                      : !open
                        ? 'All opening bosses are covered.'
                        : board.canManage
                          ? 'Claim one boss or assign a teammate.'
                          : 'Claim one boss for the start of the season.'}
            </p>
          </div>
          {onRefresh ? (
            <button
              className={actionClass}
              type="button"
              aria-label="Refresh board"
              title="Refresh board"
              disabled={busy || refreshing}
              onClick={() => {
                setChanged(false)
                onRefresh()
              }}
            >
              <RefreshCw
                aria-hidden="true"
                size={17}
                className={refreshing ? 'motion-safe:animate-spin' : ''}
              />
            </button>
          ) : null}
        </div>
        {all > 0 ? (
          <SegmentedToggle<Filter>
            className="no-transition w-full @min-[36rem]/opening:w-auto"
            label="Opening boss status"
            options={[
              { value: 'all', label: 'All ' + all },
              { value: 'open', label: 'Open ' + open },
              { value: 'taken', label: 'Taken ' + taken }
            ]}
            value={filter}
            onChange={setFilter}
          />
        ) : null}
      </div>
      {error || stale || changed ? (
        <div tabIndex={-1} ref={notice}>
          <InlineAlert
            tone={error ? 'danger' : 'warning'}
            role="alert"
            title={
              stale
                ? 'Could not refresh the board'
                : changed
                  ? 'The lineup changed'
                  : 'Could not update this boss'
            }
          >
            {stale
              ? 'Showing the last lineup. Refresh the board before making changes.'
              : changed
                ? 'Check who holds this boss before trying again.'
                : error}
          </InlineAlert>
        </div>
      ) : null}
      {mine ? (
        <Panel variant="raised">
          <div className="flex items-center gap-3">
            {myBoss ? (
              <div aria-hidden="true">
                <BossPortrait
                  size="small"
                  bossName={myBoss.bossName}
                  className="size-10!"
                />
              </div>
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="text-xs text-secondary-wh40k">
                {mine.assigned ? 'Assigned to you' : 'Your opening boss'}
              </div>
              <div className="text-sm font-bold text-primary-wh40k wrap-anywhere">
                {slotLabel(mine)} {myBoss?.bossName}
              </div>
            </div>
            <button
              type="button"
              className={actionClass}
              disabled={blocked}
              onClick={() => finish(mine, () => onRelease())}
              aria-label={(
                'Release ' +
                slotLabel(mine) +
                ' ' +
                (myBoss?.bossName ?? '')
              ).trim()}
            >
              Release
            </button>
          </div>
        </Panel>
      ) : null}
      {all === 0 ? (
        <Panel>
          <EmptyState title="No boss lineup for this season yet">
            The opening bosses appear here once the lineup is known.
          </EmptyState>
        </Panel>
      ) : !filtered.length ? (
        <Panel>
          <EmptyState
            title={
              filter === 'open'
                ? 'Every boss is covered'
                : 'No one has a boss yet'
            }
            action={
              <button
                type="button"
                className={actionClass}
                onClick={() => {
                  setFilter('all')
                  header.current?.focus()
                }}
              >
                Show all bosses
              </button>
            }
          />
        </Panel>
      ) : (
        <div className="grid min-w-0 items-start gap-(--kit-gap) @min-[56rem]/opening:grid-cols-3">
          {CLAIM_TIERS.map((tier) => {
            const slots = filtered.filter((slot) => slot.tier === tier)
            if (!slots.length) return null
            const lineup = board.slots.filter((slot) => slot.tier === tier)
            const free = lineup.filter(
              (slot) => !byKey.has(slotKey(slot))
            ).length
            return (
              <Panel key={tier} flush aria-label={CLAIM_TIER_LABEL[tier]}>
                <div className="flex items-center gap-2 border-b border-(--card-border) bg-(--bg-secondary) px-(--kit-pad) py-2">
                  <h3 className="mr-auto text-sm font-bold text-primary-wh40k">
                    {CLAIM_TIER_LABEL[tier]}
                  </h3>
                  <span className="text-xs font-medium text-secondary-wh40k tabular-nums">
                    {filter === 'taken'
                      ? slots.length + ' taken'
                      : free
                        ? free + ' open'
                        : 'Covered'}
                  </span>
                  <span className="flex gap-0.5" aria-hidden="true">
                    {lineup.map((slot) => (
                      <span
                        key={slotKey(slot)}
                        className={
                          'h-2 w-3 rounded-xs border ' +
                          (byKey.has(slotKey(slot))
                            ? 'border-(--accent) bg-(--accent)'
                            : 'border-(--card-border) bg-(--card-bg)')
                        }
                      />
                    ))}
                  </span>
                </div>
                <ul className="divide-y divide-(--card-border)">
                  {slots.map((slot) => {
                    const key = slotKey(slot)
                    const claim = byKey.get(key)
                    const own = !!claim && claim.playerId === board.me
                    return (
                      <li
                        key={key}
                        tabIndex={-1}
                        ref={(row) => {
                          if (row) rows.current.set(key, row)
                          else rows.current.delete(key)
                        }}
                        className="flex min-h-17 min-w-0 items-center gap-2 px-(--kit-pad) py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--primary)"
                      >
                        <OpeningBoss
                          slot={slot}
                          claim={claim}
                          mine={own}
                          disabled={blocked}
                          onClaim={
                            board.me && !mine
                              ? () => finish(slot, () => onClaim(slot))
                              : undefined
                          }
                          onAssign={
                            board.canManage && available.length
                              ? () => begin(slot)
                              : undefined
                          }
                          onClear={
                            board.canManage && !own
                              ? () => begin(slot, claim)
                              : undefined
                          }
                        />
                      </li>
                    )
                  })}
                </ul>
              </Panel>
            )
          })}
        </div>
      )}
      {review?.claim ? (
        <ConfirmDialog
          open
          title="Clear this claim?"
          description={
            review.claim.playerName +
            ' will give up ' +
            slotLabel(review.slot) +
            ' ' +
            review.slot.bossName +
            '. The boss will be open to the guild.'
          }
          confirmLabel="Clear claim"
          tone="warning"
          onCancel={() => setReview(null)}
          onConfirm={() => {
            const holder = review.claim?.playerId
            if (holder) finish(review.slot, () => onRelease(holder))
          }}
        />
      ) : review ? (
        <MemberChoice
          slot={review.slot}
          members={available}
          onClose={() => setReview(null)}
          onChoose={(playerId) =>
            finish(review.slot, () => onClaim(review.slot, playerId))
          }
        />
      ) : null}
    </div>
  )
}
