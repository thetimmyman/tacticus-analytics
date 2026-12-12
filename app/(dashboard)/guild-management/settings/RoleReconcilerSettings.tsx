'use client'

import { useEffect, useState } from 'react'
import { Button, Switch } from '@tacticus/ui-kit'
import { RefreshCw } from 'lucide-react'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import type { RoleThresholds } from '@/app/lib/discord/role-tier-thresholds'
import { cn } from '@/app/lib/utils/cn'

// Only ADDS roles and never touches a non-'auto' player_meta_roles row; "Resync now" ignores the toggle.

interface RoleReconcilerSettingsProps {
  guildCode: string
  canManage: boolean
  className?: string
}

type Tier = 'optimal' | 'strong' | 'suitable'

interface ConfigState {
  thresholds?: RoleThresholds
  autoRoleAssignEnabled: boolean
  autoRoleAssignTier: Tier
}

interface ReconcileSummary {
  members_evaluated: number
  roles_added: number
  skipped_manual: number
  skipped_already_present: number
  skipped_no_discord_user: number
  skipped_threshold_not_met: number
  failed: number
  duration_ms: number
}

const tiers = {
  optimal: 'Optimal',
  strong: 'Strong',
  suitable: 'Suitable'
} as const

export function RoleReconcilerSettings({
  guildCode,
  canManage,
  className
}: RoleReconcilerSettingsProps) {
  const [config, setConfig] = useState<ConfigState | null>(null)
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<'save' | 'run' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [last, setLast] = useState<ReconcileSummary | null>(null)

  useEffect(() => {
    let current = true
    async function load() {
      setConfig(null)
      setFailed(false)
      try {
        const response = await fetch(
          '/api/guild-roles/config?guild_code=' + encodeURIComponent(guildCode),
          { cache: 'no-store' }
        )
        const data = await response.json()
        if (
          !response.ok ||
          typeof data?.auto_role_assign_enabled !== 'boolean' ||
          !Object.hasOwn(tiers, data.auto_role_assign_tier)
        )
          throw Error()
        if (current)
          setConfig({
            autoRoleAssignEnabled: data.auto_role_assign_enabled,
            autoRoleAssignTier: data.auto_role_assign_tier,
            thresholds: data.thresholds
          })
      } catch {
        if (current) setFailed(true)
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [guildCode, attempt])

  if (failed)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert">Couldn’t load the saved role settings.</p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => retry((n) => n + 1)}
        >
          Try again
        </Button>
      </div>
    )
  if (!config) return <p role="status">Loading team roles…</p>
  const disabled = !canManage || !!busy

  async function save(
    update:
      { auto_role_assign_enabled: boolean } | { auto_role_assign_tier: Tier }
  ) {
    if (!config || disabled) return
    const previous = config
    const next =
      'auto_role_assign_enabled' in update
        ? {
            ...previous,
            autoRoleAssignEnabled: update.auto_role_assign_enabled
          }
        : { ...previous, autoRoleAssignTier: update.auto_role_assign_tier }
    setBusy('save')
    setNotice('')
    setError(null)
    setConfig(next)
    try {
      const response = await fetch('/api/guild-roles/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_code: guildCode, ...update })
      })
      const data = await response.json()
      if (!response.ok || data?.success !== true) throw Error()
      setNotice('Role settings saved.')
    } catch {
      setConfig(previous)
      setError('Couldn’t save. The previous settings are shown. Try again.')
    } finally {
      setBusy(null)
    }
  }

  async function resync() {
    if (disabled) return
    setBusy('run')
    setNotice('')
    setError(null)
    setLast(null)
    try {
      const response = await fetch('/api/guild-roles/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guild_code: guildCode })
      })
      const data = await response.json()
      if (!response.ok || data?.success !== true || !data.result) throw Error()
      setLast(data.result)
      setNotice(
        data.result.failed
          ? 'Resync finished with some failures.'
          : 'Resync complete.'
      )
    } catch {
      setError(
        'Couldn’t confirm the resync. Check the team roles before you try again.'
      )
    } finally {
      setBusy(null)
      setConfirm(false)
    }
  }

  return (
    <div className={cn('space-y-(--kit-pad) text-sm', className)}>
      <div className="flex min-h-11 items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3 id="assign-team-roles" className="font-semibold">
            Assign team roles after sync
          </h3>
          <p className="text-secondary-wh40k">
            {config.autoRoleAssignEnabled
              ? 'Automatic assignment is on.'
              : 'Automatic assignment is off.'}{' '}
            Changes save immediately.
          </p>
        </div>
        <Switch
          checked={config.autoRoleAssignEnabled}
          aria-labelledby="assign-team-roles"
          disabled={disabled}
          onCheckedChange={(value) => save({ auto_role_assign_enabled: value })}
          className="shrink-0 before:absolute before:-inset-y-2.5 before:inset-x-0"
        />
      </div>
      <fieldset
        className="grid min-w-0 gap-1.5 sm:grid-cols-3"
        disabled={disabled}
      >
        <legend className="mb-2 font-semibold">Minimum team coverage</legend>
        {(Object.keys(tiers) as Tier[]).map((tier) => (
          <label
            key={tier}
            className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 rounded-lg border border-(--card-border) p-2.5 has-checked:border-(--accent) has-checked:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]"
          >
            <input
              type="radio"
              name="qualification-tier"
              checked={config.autoRoleAssignTier === tier}
              onChange={() => save({ auto_role_assign_tier: tier })}
              className="size-4 shrink-0 accent-(--accent)"
            />
            <span className="font-semibold">{tiers[tier]}</span>
            {config.thresholds?.[tier] != null && (
              <span className="ml-auto font-mono text-secondary-wh40k">
                {config.thresholds[tier]}%
              </span>
            )}
          </label>
        ))}
      </fieldset>
      <p className="text-secondary-wh40k">
        Each member’s two strongest eligible teams qualify if they spent at
        least 5 tokens on that team across the last 3 seasons. Manual roles stay
        in place.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--card-border) pt-(--kit-pad)">
        <p className="min-w-0 flex-1 basis-48 text-secondary-wh40k">
          Resync adds qualifying Discord roles now, even when automatic
          assignment is off.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full gap-2 sm:w-auto"
          disabled={disabled}
          onClick={() => setConfirm(true)}
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          Resync now
        </Button>
      </div>
      <p role="status" className="font-medium empty:hidden">
        {busy === 'save' ? 'Saving…' : notice}
      </p>
      {error && (
        <p role="alert" className="border-l-2 border-(--danger) pl-2">
          {error}
        </p>
      )}
      {last && (
        <dl className="grid gap-x-5 gap-y-1.5 rounded-xl bg-(--hover-bg) p-(--kit-pad) text-xs sm:grid-cols-2 sm:text-sm">
          {(
            [
              ['Members checked', last.members_evaluated],
              ['Roles added', last.roles_added],
              ['Manual roles', last.skipped_manual],
              ['Already assigned', last.skipped_already_present],
              ['No Discord link', last.skipped_no_discord_user],
              ['Below threshold', last.skipped_threshold_not_met],
              ['Failed', last.failed],
              ['Time (ms)', last.duration_ms]
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-2"
            >
              <dt className="text-secondary-wh40k">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <ConfirmDialog
        open={confirm}
        title="Resync Discord roles?"
        description="This adds roles for eligible members now. It keeps all existing roles."
        confirmLabel="Resync now"
        busyLabel="Assigning roles…"
        busy={busy === 'run'}
        onCancel={() => setConfirm(false)}
        onConfirm={resync}
      />
    </div>
  )
}
