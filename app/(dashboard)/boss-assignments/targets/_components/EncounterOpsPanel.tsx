'use client'

// Shares the /boss-playbooks controls and writers so the surfaces cannot drift.
// Every field saves immediately; a deferred save loses edits on navigation.

import { useRef, useState } from 'react'
import {
  BehaviourToggle,
  NotesInput,
  RoleListInput,
  ThresholdPicker,
  type OpsRoleEntry,
  type ReusableRole
} from '@/app/components/boss-ops'
import {
  MirrorWriteError,
  saveEncounterBehaviour,
  saveEncounterNotes,
  saveEncounterRoles,
  type EncounterRef
} from '@/app/lib/boss-ops/persist-encounter-ops'
import type { EncounterOpsEntry } from '@/app/lib/boss-ops/encounter-ops-merge'
import type {
  SideBehaviour,
  SaveStatus
} from '@/app/lib/boss-ops/encounter-ops-types'

export interface EncounterOpsPanelProps {
  title: string
  ops: EncounterOpsEntry
  /** Officer/leader of THIS guild; the routes have no app-admin bypass. */
  canManage: boolean
  /** A failed read looks empty ('kill'), so editing would silently un-skip a prime. */
  loadFailed: boolean
  seasonNumber: string
  isCurrentSeason: boolean
  guildCode: string
  /** Lets the skip mirror preserve a real value. */
  currentTargetTokens: number
  reusableRoles: ReusableRole[]
  onSaved: () => void
}

type FieldStatus = { status: SaveStatus; note?: string }

export function EncounterOpsPanel({
  ops,
  canManage,
  loadFailed,
  seasonNumber,
  isCurrentSeason,
  guildCode,
  currentTargetTokens,
  reusableRoles,
  onSaved
}: EncounterOpsPanelProps) {
  const [savedNotes, setSavedNotes] = useState(ops.notes ?? '')
  const [roles, setRoles] = useState<OpsRoleEntry[]>(() =>
    ops.roleIds.map((id) => ({
      id,
      label: ops.roleLabels[id] ?? '',
      clientKey: `role-${id}`
    }))
  )
  const [behaviour, setBehaviour] = useState<SideBehaviour>(ops.behaviour)
  const [threshold, setThreshold] = useState<number>(ops.thresholdHpPct ?? 60)
  const [fields, setFields] = useState<Record<string, FieldStatus>>({})
  // One in-flight chain per row: the fields echo the same herald_boss_config row, so
  // concurrent saves could echo stale values.
  const inFlightRow = useRef<Promise<unknown>>(Promise.resolve())
  const lastSaved = useRef<Record<string, string>>({})

  const disabled = !canManage || loadFailed
  const isPrime = ops.encounterId !== 0

  const ref: EncounterRef = {
    guildCode,
    bossType: ops.bossType,
    rarity: ops.rarity,
    set: ops.set,
    encounterId: ops.encounterId,
    seasonNumber,
    isCurrentSeason
  }

  const mark = (field: string, status: FieldStatus) =>
    setFields((prev) => ({ ...prev, [field]: status }))

  const run = async (
    field: string,
    fn: () => Promise<void>,
    dedupeKey?: string
  ) => {
    if (dedupeKey !== undefined && lastSaved.current[field] === dedupeKey)
      return
    mark(field, { status: 'saving' })
    try {
      const chained = inFlightRow.current.then(fn, fn)
      inFlightRow.current = chained
      await chained
      if (dedupeKey !== undefined) lastSaved.current[field] = dedupeKey
      mark(field, { status: 'saved' })
      onSaved()
    } catch (error) {
      // A mirror failure means the authoritative write landed; say which view is stale.
      if (error instanceof MirrorWriteError) {
        mark(field, { status: 'saved', note: error.message })
        onSaved()
        return
      }
      mark(field, {
        status: 'error',
        note: error instanceof Error ? error.message : 'Save failed'
      })
      // MUST rethrow: NotesInput keeps its editor and draft only when onChange rejects.
      throw error
    }
  }

  const statusLine = (field: string) => {
    const f = fields[field]
    if (!f || f.status === 'idle') return null
    const error = f.status === 'error'
    const label =
      f.status === 'saving'
        ? 'Saving…'
        : error
          ? 'Change not saved. Try again.'
          : (f.note ?? 'Saved')
    return (
      <p
        role={error ? 'alert' : 'status'}
        className="mt-1 text-sm font-semibold wrap-anywhere"
      >
        {label}
      </p>
    )
  }

  if (loadFailed)
    return (
      <p role="alert" className="pb-2 text-sm font-semibold">
        Settings are unavailable. Close this panel and reload the rules to try
        again.
      </p>
    )
  const updatingRule = fields.behaviour?.status === 'saving'
  return (
    <div className="divide-y divide-(--card-border) text-sm text-primary-wh40k [&>div]:py-2">
      <p className="pb-2 text-sm text-secondary-wh40k">
        Season {seasonNumber} ·{' '}
        {isPrime
          ? 'Applies to this prime only.'
          : 'Main bosses are always included.'}
      </p>
      <div>
        <RoleListInput
          label="Discord ping roles"
          roles={roles}
          reusableRoles={reusableRoles}
          disabled={disabled}
          onRememberRoles={() => {}}
          onChange={async (next) => {
            const payload = next.map((r) => ({
              id: r.id.trim(),
              label: r.label
            }))
            await run(
              'roles',
              () => saveEncounterRoles(ref, payload),
              JSON.stringify(payload)
            )
            setRoles(next)
          }}
        />
        {/* Roles are keyed (guild_code, boss_id), so they are not season-scoped. */}
        <div className="mt-1 text-xs text-secondary-wh40k">
          Changes to ping roles apply to every season.
        </div>
        {statusLine('roles')}
      </div>

      <div>
        <NotesInput
          label="Ping notes"
          value={savedNotes}
          disabled={disabled}
          placeholder="Shown in the Herald Discord post for this encounter."
          onChange={async (value) => {
            await run('notes', () => saveEncounterNotes(ref, value))
            setSavedNotes(value)
          }}
        />
        {statusLine('notes')}
      </div>

      {isPrime && (
        <div>
          <div className="mb-1 text-sm font-semibold">Rule</div>
          <BehaviourToggle
            value={behaviour}
            disabled={disabled}
            busy={updatingRule}
            onChange={(next) => {
              // run() records the failure and rethrows for the notes editor; swallow it here.
              void run('behaviour', () =>
                saveEncounterBehaviour(ref, {
                  behaviour: next,
                  thresholdHpPct: threshold,
                  // Compare against the persisted value so kill<->threshold never touches boss_target_tokens.
                  wasSkipped: behaviour === 'skip',
                  currentTargetTokens
                })
              )
                .then(() => setBehaviour(next))
                .catch(() => {})
            }}
          />
          {behaviour === 'threshold' && (
            <div className="mt-2">
              <div className="mb-1 text-sm font-semibold">HP remaining</div>
              <ThresholdPicker
                value={threshold}
                disabled={disabled}
                busy={updatingRule}
                onChange={(next) => {
                  // The field status carries the error; swallow the rethrow.
                  void run('behaviour', () =>
                    saveEncounterBehaviour(ref, {
                      behaviour: 'threshold',
                      thresholdHpPct: next,
                      // Already on threshold, so skip is not changing.
                      wasSkipped: false,
                      currentTargetTokens
                    })
                  )
                    .then(() => setThreshold(next))
                    .catch(() => {})
                }}
              />
            </div>
          )}
          {statusLine('behaviour')}
        </div>
      )}

      {!canManage && (
        <div className="text-xs text-secondary-wh40k">
          Guild officers and leaders can edit these settings.
        </div>
      )}
    </div>
  )
}
