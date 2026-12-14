'use client'

import { useId, useState } from 'react'
import { Button } from '@tacticus/ui-kit'
import { Search } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  slotLabel,
  type ClaimSlot,
  type ClaimRosterEntry
} from '@/app/lib/season-start/claims'

interface MemberChoiceProps {
  slot: ClaimSlot
  members: ClaimRosterEntry[]
  onClose: () => void
  onChoose: (playerId: string) => void
}

export function MemberChoice({
  slot,
  members,
  onClose,
  onChoose
}: MemberChoiceProps) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [choice, setChoice] = useState<string | null>(null)
  const list = members.filter((member) =>
    member.name.toLowerCase().includes(query.trim().toLowerCase())
  )
  const member = list.find((person) => person.playerId === choice)
  const unavailable = choice !== null && !member
  return (
    <ModalShell
      size="sm"
      titleId={id}
      showCloseButton={false}
      onClose={onClose}
      contentClassName="space-y-3! bg-(--dropdown-bg-solid)! p-4!"
    >
      <div className="flex items-center gap-3">
        <div aria-hidden="true">
          <BossPortrait bossName={slot.bossName} size="small" />
        </div>
        <div className="min-w-0">
          <h2
            className="text-base font-semibold text-primary-wh40k wrap-anywhere"
            id={id}
          >
            Assign {slotLabel(slot)} {slot.bossName}
          </h2>
          <p className="text-xs text-secondary-wh40k">
            Choose a teammate without an opening boss.
          </p>
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3 focus-within:outline-2 focus-within:outline-(--primary)">
        <Search
          size={16}
          aria-hidden="true"
          className="shrink-0 text-secondary-wh40k"
        />
        <input
          type="search"
          aria-label="Find a member"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setChoice(null)
          }}
          placeholder="Find a member"
          className="min-h-11 w-full min-w-0 bg-transparent text-base text-primary-wh40k placeholder:text-secondary-wh40k focus:outline-hidden"
        />
      </label>
      <fieldset className="min-w-0">
        <legend
          className="mb-1 text-xs font-semibold text-secondary-wh40k"
          aria-live="polite"
        >
          {list.length} available
        </legend>
        <div className="max-h-[clamp(8.5rem,36dvh,23rem)] overflow-y-auto overscroll-contain rounded-lg border border-(--card-border) divide-y divide-(--card-border)">
          {list.length === 0 ? (
            <p className="p-3 text-sm text-secondary-wh40k">
              {members.length
                ? 'No matches. Try a shorter name.'
                : 'Every teammate has a boss.'}
            </p>
          ) : (
            list.map((person) => (
              <label
                key={person.playerId}
                className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm text-primary-wh40k hover:bg-(--hover-bg) has-checked:bg-(--hover-bg) has-checked:font-semibold has-focus-visible:inset-ring-2 has-focus-visible:inset-ring-(--primary)"
              >
                <input
                  className="size-4 shrink-0 accent-(--primary)"
                  name={id}
                  type="radio"
                  checked={person.playerId === choice}
                  onChange={() => setChoice(person.playerId)}
                />
                <span className="min-w-0 wrap-anywhere">{person.name}</span>
              </label>
            ))
          )}
        </div>
      </fieldset>
      {unavailable ? (
        <p role="alert" className="text-sm text-primary-wh40k">
          This member is no longer available. Choose another teammate.
        </p>
      ) : member ? (
        <p role="status" className="text-sm wrap-anywhere">
          <strong>{member.name}</strong> will take {slotLabel(slot)}{' '}
          {slot.bossName}.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          size="sm"
          className="min-h-11"
          variant="outline"
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          size="sm"
          className="min-h-11"
          disabled={!member}
          onClick={() => {
            if (member) onChoose(member.playerId)
          }}
        >
          Assign boss
        </Button>
      </div>
    </ModalShell>
  )
}
