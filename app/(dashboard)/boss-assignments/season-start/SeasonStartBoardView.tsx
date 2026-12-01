'use client'

import { useState } from 'react'
import { Button, Chip, EmptyState, Panel } from '@tacticus/ui-kit'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import {
  CLAIM_TIERS,
  CLAIM_TIER_LABEL,
  slotKey,
  slotLabel,
  type ClaimSlot,
  type SeasonStartBoard,
  type SeasonStartClaim
} from '@/app/lib/season-start/claims'

export interface SeasonStartBoardViewProps {
  board: SeasonStartBoard
  /** True while a claim or release is being saved. */
  busy?: boolean
  /** Why the last claim or release failed, when it did. */
  error?: string | null
  onClaim: (slot: ClaimSlot, playerId?: string) => void
  onRelease: (playerId?: string) => void
  onRefresh?: () => void
}

const textButton =
  'inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-(--card-border) px-3 text-xs font-medium text-primary-wh40k hover:inset-ring-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:pointer-events-none disabled:opacity-40 sm:min-h-8 sm:pointer-coarse:min-h-11'

const selectClass =
  'appearance-none min-h-11 min-w-0 max-w-40 rounded-md border border-(--card-border) bg-transparent px-2 text-xs text-primary-wh40k focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) sm:min-h-8 sm:pointer-coarse:min-h-11'

/** One boss row: who holds it, and what the viewer may do about it. */
function SlotRow({
  slot,
  claim,
  board,
  busy,
  onClaim,
  onRelease
}: {
  slot: ClaimSlot
  claim: SeasonStartClaim | undefined
  board: SeasonStartBoard
  busy: boolean
  onClaim: SeasonStartBoardViewProps['onClaim']
  onRelease: SeasonStartBoardViewProps['onRelease']
}) {
  const mine = claim !== undefined && claim.playerId === board.me
  const iHoldOne = board.claims.some((c) => c.playerId === board.me)
  const free = board.roster.filter(
    (m) => !board.claims.some((c) => c.playerId === m.playerId)
  )
  const label = `${CLAIM_TIER_LABEL[slot.tier]} set ${slot.set + 1}, ${slot.bossName}`

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
      <span
        className="w-8 shrink-0 text-xs font-semibold tabular-nums text-secondary-wh40k"
        aria-hidden="true"
      >
        {slotLabel(slot)}
      </span>
      <span className="min-w-0 flex-1 basis-40 break-words text-sm text-primary-wh40k">
        {slot.bossName}
        <span className="sr-only">
          {`, ${CLAIM_TIER_LABEL[slot.tier]} set ${slot.set + 1}`}
        </span>
      </span>
      {claim ? (
        <span className="flex min-w-0 items-center gap-2">
          <Chip tone={mine ? 'accent' : 'neutral'} icon={null}>
            <span className="max-w-32 truncate sm:max-w-48">
              {mine ? 'You' : claim.playerName}
            </span>
          </Chip>
          {claim.assigned ? (
            <span className="text-[10.5px] text-secondary-wh40k">assigned</span>
          ) : null}
          {mine || board.canManage ? (
            <button
              type="button"
              className={textButton}
              disabled={busy}
              aria-label={`${mine ? 'Release' : 'Clear'} ${label}`}
              onClick={() => onRelease(mine ? undefined : claim.playerId)}
            >
              {mine ? 'Release' : 'Clear'}
            </button>
          ) : null}
        </span>
      ) : (
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-xs text-secondary-wh40k">Open</span>
          {board.me ? (
            <button
              type="button"
              className={textButton}
              disabled={busy || iHoldOne}
              title={iHoldOne ? 'Release your boss to pick another' : undefined}
              aria-label={`Claim ${label}`}
              onClick={() => onClaim(slot)}
            >
              Claim
            </button>
          ) : null}
          {board.canManage && free.length > 0 ? (
            <select
              className={selectClass}
              value=""
              disabled={busy}
              aria-label={`Assign ${label} to a member`}
              onChange={(event) => {
                if (event.target.value) onClaim(slot, event.target.value)
              }}
            >
              <option value="">Assign to…</option>
              {free.map((member) => (
                <option key={member.playerId} value={member.playerId}>
                  {member.name}
                </option>
              ))}
            </select>
          ) : null}
        </span>
      )}
    </li>
  )
}

/** The guild's opening-boss claims for one season, grouped by rarity. */
export default function SeasonStartBoardView({
  board,
  busy = false,
  error = null,
  onClaim,
  onRelease,
  onRefresh
}: SeasonStartBoardViewProps) {
  const [dismissed, setDismissed] = useState<string | null>(null)
  const byKey = new Map(board.claims.map((c) => [slotKey(c), c]))
  const mine = board.claims.find((c) => c.playerId === board.me)
  const claimed = board.claims.length
  const visibleError = error && error !== dismissed ? error : null

  if (board.slots.length === 0) {
    return (
      <Panel>
        <EmptyState title="No boss lineup for this season yet">
          The opening bosses appear here once the season&apos;s lineup is known.
        </EmptyState>
      </Panel>
    )
  }

  const mineSlot = mine
    ? board.slots.find((s) => s.tier === mine.tier && s.set === mine.set)
    : undefined

  return (
    <div className="space-y-3">
      {visibleError ? (
        <InlineAlert
          tone="danger"
          role="alert"
          title="That did not go through"
          action={
            <Button
              size="sm"
              variant="outline"
              className="min-h-11 sm:min-h-8"
              onClick={() => {
                setDismissed(visibleError)
                onRefresh?.()
              }}
            >
              Reload board
            </Button>
          }
        >
          {visibleError}
        </InlineAlert>
      ) : null}

      <Panel
        title={`Season ${board.season} opening bosses`}
        headingLevel={2}
        meta={`${claimed} claimed · ${board.me ? (mineSlot ? `yours: ${slotLabel(mineSlot)} ${mineSlot.bossName}` : 'you have not picked one') : 'you are not on this guild’s roster'}`}
      >
        <p className="mb-2 text-xs text-secondary-wh40k">
          Pick one opening boss so the guild does not double up.
          {board.canManage ? ' Officers can assign or clear any member.' : ''}
        </p>
        <div className="space-y-3">
          {CLAIM_TIERS.map((tier) => {
            const slots = board.slots.filter((s) => s.tier === tier)
            if (slots.length === 0) return null
            return (
              <section key={tier} aria-label={CLAIM_TIER_LABEL[tier]}>
                <h3 className="border-b border-(--card-border) pb-1 text-xs font-semibold uppercase tracking-wide text-secondary-wh40k">
                  {CLAIM_TIER_LABEL[tier]}
                </h3>
                <ul className="divide-y divide-(--card-border)">
                  {slots.map((slot) => (
                    <SlotRow
                      key={slotKey(slot)}
                      slot={slot}
                      claim={byKey.get(slotKey(slot))}
                      board={board}
                      busy={busy}
                      onClaim={onClaim}
                      onRelease={onRelease}
                    />
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </Panel>
    </div>
  )
}
