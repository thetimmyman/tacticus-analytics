'use client'

import { Check, UserRoundPlus } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  slotLabel,
  type SeasonStartClaim,
  type ClaimSlot
} from '@/app/lib/season-start/claims'

interface OpeningBossProps {
  slot: ClaimSlot
  claim?: SeasonStartClaim
  mine: boolean
  disabled: boolean
  onClaim?: () => void
  onClear?: () => void
  onAssign?: () => void
}

export const actionClass =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:cursor-not-allowed disabled:opacity-60'

export function OpeningBoss({
  slot,
  claim,
  mine,
  onClaim,
  onClear,
  onAssign,
  disabled
}: OpeningBossProps) {
  const label = slotLabel(slot)
  const name = label + ' ' + slot.bossName
  return (
    <>
      <div aria-hidden="true" className="relative shrink-0 pb-2">
        <BossPortrait
          size="small"
          bossName={slot.bossName}
          className="size-10!"
        />
        <span className="absolute inset-x-1 bottom-0 rounded border border-(--card-border) bg-(--dropdown-bg-solid) text-center text-micro font-bold leading-4 text-primary-wh40k tabular-nums">
          {label}
        </span>
      </div>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <div className="text-sm leading-snug font-semibold text-primary-wh40k">
          <span className="sr-only">{label} </span>
          {slot.bossName}
        </div>
        {claim ? (
          <div className="mt-0.5 text-xs leading-snug text-secondary-wh40k">
            <Check size={13} className="mr-1 inline" aria-hidden="true" />
            {mine ? <strong>Your boss</strong> : claim.playerName}
            {claim.assigned ? ' · Assigned' : ''}
          </div>
        ) : (
          <div className="mt-0.5 text-xs font-medium text-secondary-wh40k">
            Open
          </div>
        )}
      </div>
      {claim ? (
        onClear ? (
          <button
            type="button"
            aria-label={'Clear ' + name + ' for ' + claim.playerName}
            disabled={disabled}
            onClick={onClear}
            className={actionClass}
          >
            Clear
          </button>
        ) : null
      ) : onClaim || onAssign ? (
        <div className="flex shrink-0 gap-1">
          {onClaim ? (
            <button
              type="button"
              aria-label={'Claim ' + name}
              onClick={onClaim}
              disabled={disabled}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[color-mix(in_srgb,var(--primary)_55%,var(--card-border))] bg-(--workspace-current-bg) px-2.5 text-xs font-semibold text-primary-wh40k transition-colors hover:border-(--primary) hover:bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--primary) disabled:cursor-not-allowed disabled:opacity-60"
            >
              Claim
            </button>
          ) : null}
          {onAssign ? (
            <button
              type="button"
              aria-label={'Assign ' + name}
              onClick={onAssign}
              disabled={disabled}
              className={actionClass}
              title="Assign a teammate"
            >
              {onClaim ? (
                <UserRoundPlus aria-hidden="true" size={17} />
              ) : (
                'Assign'
              )}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
