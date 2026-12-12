'use client'

import { useId, useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { ModalShell } from '@/app/components/ui/ModalShell'
import {
  DISCORD_ROLE_ID_REGEX,
  newDraftRole,
  roleRowKey,
  sanitizeRoleIdInput
} from '@/app/lib/boss-ops/roles'
import type { OpsRoleEntry, ReusableRole } from './types'

const control =
  'min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--bg-primary) px-2 text-base font-normal text-primary-wh40k'
const action =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold hover:bg-(--hover-bg)'
export function RoleListInput({
  label,
  roles,
  reusableRoles,
  disabled,
  onRememberRoles,
  onChange
}: {
  label: string
  roles: OpsRoleEntry[]
  reusableRoles: ReusableRole[]
  disabled: boolean
  onRememberRoles: (roles: OpsRoleEntry[]) => void
  onChange: (roles: OpsRoleEntry[]) => void | Promise<void>
}) {
  const [editing, select] = useState<number | null>(null)
  const [draft, edit] = useState<OpsRoleEntry | null>(null)
  const [error, fail] = useState('')
  const [saving, save] = useState(false)
  const [query, search] = useState('')
  const [remove, confirm] = useState(false)
  const title = useId()
  const hint = useId()
  const otherIds = new Set(
    roles.filter((_, index) => index !== editing).map((r) => r.id)
  )
  const available = reusableRoles.filter((role) => !otherIds.has(role.id))
  const filtered = available.filter(
    (role) =>
      role.label.toLowerCase().includes(query.trim().toLowerCase()) ||
      role.id.includes(query.trim())
  )
  const begin = (index: number | null) => {
    if (disabled) return
    select(index)
    edit(index == null ? newDraftRole() : (roles[index] ?? null))
    search('')
    fail('')
    confirm(false)
  }
  const submit = async () => {
    if (!draft || disabled || saving) return
    const id = draft.id.trim()
    if (!remove && !DISCORD_ROLE_ID_REGEX.test(id)) {
      fail('Enter a Discord role ID with 17 to 20 digits.')
      return
    }
    if (!remove && otherIds.has(id)) {
      fail('This role is already on the list.')
      return
    }
    const next = [...roles]
    const replacement = { ...draft, id, label: draft.label.trim() }
    if (editing === null) next.push(replacement)
    else if (remove) next.splice(editing, 1)
    else next[editing] = replacement
    save(true)
    fail('')
    try {
      await onChange(next)
      onRememberRoles(next)
      edit(null)
    } catch {
      fail('The role change could not be saved. Try again.')
    } finally {
      save(false)
    }
  }
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex min-h-11 items-center justify-between gap-1">
        <span className="text-sm font-semibold wrap-anywhere">{label}</span>
        {!disabled && (
          <button
            className={action}
            type="button"
            aria-haspopup="dialog"
            onClick={() => begin(null)}
          >
            <Plus className="size-4" aria-hidden />
            Add role
          </button>
        )}
      </div>
      {roles.length ? (
        roles.map((role, index) => (
          <div
            key={roleRowKey(role)}
            className="flex min-w-0 items-center justify-between gap-1 rounded-lg bg-(--hover-bg) px-2 py-1 text-sm"
          >
            <span className="min-w-0 wrap-anywhere">
              {role.label && <strong className="block">{role.label}</strong>}
              <span className="text-xs text-secondary-wh40k tabular-nums">
                {role.id || 'Role ID needed'}
              </span>
            </span>
            {!disabled && (
              <button
                className={action}
                aria-haspopup="dialog"
                type="button"
                aria-label={'Edit role ' + (role.label || String(index + 1))}
                onClick={() => begin(index)}
              >
                <Pencil aria-hidden className="size-4" />
                Edit
              </button>
            )}
          </div>
        ))
      ) : (
        <p className="text-sm text-secondary-wh40k">No roles configured.</p>
      )}
      {draft && (
        <ModalShell
          size="sm"
          titleId={title}
          onClose={saving ? undefined : () => edit(null)}
          closeOnBackdropClick={false}
          showCloseButton={false}
        >
          <header>
            <h2 id={title} className="text-lg font-bold">
              {remove
                ? 'Remove role?'
                : editing == null
                  ? 'Add role'
                  : 'Edit role'}
            </h2>
            <p className="text-sm text-secondary-wh40k">
              {label} · All seasons
            </p>
          </header>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            {remove ? (
              <p className="text-sm wrap-anywhere">
                Remove {draft.label || draft.id} from the ping list for this
                encounter?
              </p>
            ) : (
              <>
                <label className="grid min-w-0 gap-1 text-sm font-medium">
                  Discord role ID
                  <input
                    disabled={saving}
                    aria-describedby={hint}
                    inputMode="numeric"
                    value={draft.id}
                    onChange={(e) => {
                      edit({
                        ...draft,
                        id: sanitizeRoleIdInput(e.target.value)
                      })
                      fail('')
                    }}
                    className={control + ' tabular-nums'}
                  />
                </label>
                <p id={hint} className="text-xs text-secondary-wh40k">
                  Paste a role ID or mention. The ID contains 17 to 20 digits.
                </p>
                <label className="grid gap-1 text-sm font-medium">
                  Label (optional)
                  <input
                    disabled={saving}
                    value={draft.label}
                    onChange={(e) => edit({ ...draft, label: e.target.value })}
                    className={control}
                  />
                </label>
                {available.length > 0 && (
                  <details>
                    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
                      Use a saved role
                    </summary>
                    <input
                      type="search"
                      aria-label="Search saved roles"
                      placeholder="Role name or ID"
                      className={control + ' placeholder:text-secondary-wh40k'}
                      disabled={saving}
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    <div className="mt-2 max-h-40 space-y-1 overflow-auto">
                      {filtered.length ? (
                        filtered.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              edit({ ...draft, id: r.id, label: r.label })
                              fail('')
                            }}
                            className="block min-h-11 w-full rounded-lg px-2 text-left text-sm wrap-anywhere hover:bg-(--hover-bg)"
                          >
                            {r.label}{' '}
                            <span className="block text-xs text-secondary-wh40k">
                              {r.id}
                            </span>
                          </button>
                        ))
                      ) : (
                        <p className="text-sm text-secondary-wh40k">
                          No matching roles
                        </p>
                      )}
                    </div>
                  </details>
                )}
              </>
            )}
            {error && (
              <p role="alert" className="text-sm font-semibold">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
              {editing != null && !remove && (
                <button
                  className={action + ' mr-auto'}
                  type="button"
                  disabled={saving}
                  aria-label="Remove role"
                  onClick={() => {
                    confirm(true)
                    fail('')
                  }}
                >
                  <Trash2 aria-hidden className="size-4" />
                </button>
              )}
              <button
                type="button"
                className={action + ' border border-(--card-border)'}
                disabled={saving}
                onClick={() => {
                  if (remove) {
                    confirm(false)
                    fail('')
                  } else edit(null)
                }}
              >
                {remove ? 'Back' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 text-sm font-semibold text-on-cta-wh40k hover:filter-none disabled:opacity-60"
                disabled={disabled || saving}
              >
                {saving ? 'Applying…' : remove ? 'Remove role' : 'Apply role'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  )
}
