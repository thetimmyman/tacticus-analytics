'use client'

import { useEffect } from 'react'
import { Switch, Input, Button } from '@tacticus/ui-kit'
import {
  Bell,
  MessageSquare,
  Combine,
  Loader2,
  Bomb,
  Swords,
  Users,
  AlignLeft,
  type LucideIcon
} from 'lucide-react'
import { cn } from '@/app/lib/utils/cn'
import { formatNumber as format } from '@/app/lib/utils/number-format'
import {
  type BombCalculationMode,
  BOMB_CALCULATION_MODES,
  bombDamagePerBomb,
  bombDamageRangeForGuildLevel,
  MAX_KNOWN_GUILD_LEVEL,
  MIN_KNOWN_GUILD_LEVEL
} from '@/app/lib/tacticus/bomb-damage'
import {
  HERALD_TOGGLE_LABEL,
  validateBombAlert,
  validateDefaultHeraldRole,
  type HeraldToggleKey,
  type BombAlertState
} from './herald-notification-model'
import { useHeraldNotificationSettings } from './useHeraldNotificationSettings'

interface HeraldNotificationTogglesProps {
  guildCode: string
  canManage: boolean
  className?: string
  onDraftChange?: (tool: string, dirty: boolean) => void
}
type Settings = ReturnType<typeof useHeraldNotificationSettings>

const switches: {
  id: HeraldToggleKey
  icon: LucideIcon
  description: string
}[] = [
  {
    id: 'notificationsEnabled',
    icon: Bell,
    description: 'Turn off to pause all Discord posts from Herald.'
  },
  {
    id: 'defeatAlertsEnabled',
    icon: Swords,
    description: 'Announce defeats as well as new bosses.'
  },
  {
    id: 'combinePrimeDeaths',
    icon: Combine,
    description: 'Group two prime defeats within 60 seconds.'
  },
  {
    id: 'mentionRolesAsText',
    icon: MessageSquare,
    description: 'Show role names without sending a ping.'
  },
  {
    id: 'compactAvailabilityPosts',
    icon: AlignLeft,
    description: 'Post links and notes as text instead of a rich card.'
  },
  {
    id: 'bombAlertEnabled',
    icon: Bomb,
    description:
      'Alert a separate channel when a boss is in range. Set the webhook below.'
  },
  {
    id: 'bombAlertPingHolders',
    icon: Users,
    description:
      'Mention linked players with bombs. If none are linked, use the role below or @everyone.'
  }
]

export function HeraldNotificationToggles({
  guildCode,
  canManage,
  className,
  onDraftChange
}: HeraldNotificationTogglesProps) {
  const settings = useHeraldNotificationSettings(guildCode, canManage)
  const {
    loading,
    loadError,
    retry,
    state,
    controlsEnabled,
    savingKey,
    handleToggle
  } = settings
  const pending = settings.defaultRoleDirty || settings.bombAlertDirty
  useEffect(() => {
    onDraftChange?.('herald-settings', pending)
  }, [pending, onDraftChange])
  if (loading)
    return (
      <p
        role="status"
        className="flex items-center gap-2 py-3 text-sm text-secondary-wh40k"
      >
        <Loader2 aria-hidden className="size-4 animate-spin" />
        Loading current settings…
      </p>
    )
  return (
    <div className={cn('space-y-(--kit-pad)', className)}>
      {loadError !== null ? (
        <div
          role="alert"
          className="space-y-1.5 border-l-2 border-(--danger) pl-3 text-sm wrap-anywhere"
        >
          <p className="font-semibold">
            Could not load the current Herald settings
          </p>
          <p>
            Saving is disabled. These defaults may differ from your saved
            settings.
          </p>
          <p className="text-xs text-secondary-wh40k">{loadError}</p>
          <Button
            type="button"
            size="sm"
            className="min-h-11"
            variant="outline"
            onClick={retry}
          >
            Retry Herald settings
          </Button>
        </div>
      ) : (
        <p className="text-sm text-secondary-wh40k">
          {canManage
            ? 'Switches save immediately. Changes apply at the next sync.'
            : 'Only guild officers and leaders can change these settings.'}
        </p>
      )}
      {!state.notificationsEnabled && (
        <p
          role="status"
          className="border-l-2 border-(--warning) pl-2 text-sm font-semibold"
        >
          Herald is paused. Turn on “Send Herald messages” to resume posts.
        </p>
      )}
      <div className="divide-y divide-(--card-border)">
        {switches.map(({ id, icon: Icon, description }) => {
          const label = HERALD_TOGGLE_LABEL[id]
          const disabled =
            !controlsEnabled ||
            savingKey !== null ||
            (id === 'bombAlertPingHolders' && !state.bombAlertEnabled)
          return (
            <div className="flex items-center gap-2 py-1" key={id}>
              <label
                htmlFor={'herald-' + id}
                className={cn(
                  'flex min-h-11 min-w-0 flex-1 items-start gap-2 py-1',
                  !disabled && 'cursor-pointer'
                )}
              >
                {savingKey === id ? (
                  <Loader2
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 animate-spin"
                  />
                ) : (
                  <Icon
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-secondary-wh40k"
                  />
                )}
                <span>
                  <span className="block font-semibold">{label}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-secondary-wh40k sm:text-sm">
                    {description}
                  </span>
                </span>
              </label>
              <Switch
                id={'herald-' + id}
                aria-label={label}
                disabled={disabled}
                checked={state[id]}
                onCheckedChange={(next) => void handleToggle(id, next)}
                className="no-transition shrink-0 after:absolute after:-inset-y-2.5 after:inset-x-0"
              />
            </div>
          )
        })}
      </div>
      <DefaultRoleEditor settings={settings} />
      <BombAlertEditor settings={settings} />
    </div>
  )
}

function DefaultRoleEditor({ settings }: { settings: Settings }) {
  const {
    defaultRole,
    setDefaultRole,
    discardDefaultRole,
    defaultRoleDirty,
    controlsEnabled,
    handleSaveDefaultRole,
    savingDefaultRole
  } = settings
  const validation = validateDefaultHeraldRole(defaultRole.roleId)
  const invalid = defaultRoleDirty && !validation.ok
  return (
    <section className="space-y-2 border-t border-(--card-border) pt-3">
      <h3 className="font-semibold">Default Herald role</h3>
      <p className="text-sm text-secondary-wh40k">
        For availability posts when no boss role or mapping matches. Leave blank
        to skip the ping.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-52">
          <label
            className="mb-1 block font-medium"
            htmlFor="herald-default-role"
          >
            Role ID (blank = no fallback)
          </label>
          <Input
            id="herald-default-role"
            value={defaultRole.roleId}
            inputMode="numeric"
            autoComplete="off"
            placeholder="17–20 digits"
            onChange={(e) => setDefaultRole({ roleId: e.target.value })}
            disabled={!controlsEnabled || savingDefaultRole}
            className="min-h-11 font-mono text-sm"
            aria-invalid={invalid}
            aria-describedby={invalid ? 'role-hint' : undefined}
          />
        </div>
        {controlsEnabled && (
          <div className="flex flex-wrap items-end gap-1">
            {defaultRoleDirty && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-11"
                aria-label="Discard role changes"
                onClick={discardDefaultRole}
                disabled={savingDefaultRole}
              >
                Discard
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="min-h-11"
              onClick={handleSaveDefaultRole}
              disabled={!defaultRoleDirty || invalid || savingDefaultRole}
            >
              {savingDefaultRole ? 'Saving…' : 'Save default role'}
            </Button>
          </div>
        )}
      </div>
      {invalid && (
        <p
          id="role-hint"
          role="status"
          className="border-l-2 border-(--danger) pl-2 text-sm"
        >
          {validation.message}
        </p>
      )}
    </section>
  )
}

const modeNames: Record<BombCalculationMode, string> = {
  worst_case: 'Worst case',
  average: 'Average',
  best_case: 'Best case'
}
const modeHelp: Record<BombCalculationMode, string> = {
  worst_case: 'Use the lowest possible damage for a conservative alert.',
  average: 'Use the midpoint. Lower rolls may fall short.',
  best_case: 'Use maximum damage. Only the highest rolls may finish the boss.'
}

function BombAlertEditor({ settings }: { settings: Settings }) {
  const {
    bombAlert,
    setBombAlert,
    controlsEnabled,
    clearWebhook,
    setClearWebhook,
    bombAlertDirty,
    discardBombAlert,
    handleSaveBombAlert,
    savingBombAlert
  } = settings
  const disabled = !controlsEnabled || savingBombAlert
  const validation = validateBombAlert(bombAlert, clearWebhook, '')
  const invalid = bombAlertDirty && !validation.ok
  const check = (field: keyof BombAlertState) => {
    const error = invalid && validation.field === field
    return {
      'aria-invalid': error,
      'aria-describedby': error ? 'bomb-alert-error' : undefined
    }
  }
  const update = (patch: Partial<BombAlertState>) =>
    setBombAlert((b) => ({ ...b, ...patch }))
  return (
    <section className="space-y-3 border-t border-(--card-border) pt-3">
      <div>
        <h3 className="font-semibold">Bomb-range alert</h3>
        <p className="mt-1 text-sm text-secondary-wh40k">
          Choose how much of the guild’s supply must cover the boss’s remaining
          HP. A lower threshold leaves more bombs in reserve.
        </p>
      </div>
      <div className="grid grid-cols-2 items-end gap-2">
        <div>
          <label
            htmlFor="bomb-alert-overkill"
            className="mb-1 block font-medium"
          >
            Overkill threshold (%)
          </label>
          <Input
            id="bomb-alert-overkill"
            type="number"
            inputMode="numeric"
            min={50}
            max={100}
            step={1}
            value={bombAlert.overkillPercent}
            onChange={(e) => update({ overkillPercent: e.target.value })}
            className="min-h-11 tabular-nums"
            disabled={disabled}
            {...check('overkillPercent')}
          />
        </div>
        <div>
          <label
            htmlFor="bomb-alert-guild-level"
            className="mb-1 block font-medium"
          >
            Guild level
          </label>
          <Input
            id="bomb-alert-guild-level"
            type="number"
            min={MIN_KNOWN_GUILD_LEVEL}
            max={100}
            inputMode="numeric"
            step={1}
            value={bombAlert.guildLevel}
            onChange={(e) => update({ guildLevel: e.target.value })}
            className="min-h-11 tabular-nums"
            disabled={disabled}
            placeholder="Auto"
            {...check('guildLevel')}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-secondary-wh40k">
        <span className="flex-1 basis-44">
          Use 50–100%. Guild level updates on the next sync.
        </span>
        {controlsEnabled && bombAlert.guildLevel && (
          <button
            type="button"
            className="min-h-11 font-semibold text-primary-wh40k underline underline-offset-4"
            onClick={() => update({ guildLevel: '' })}
            disabled={savingBombAlert}
          >
            Clear override
          </button>
        )}
      </div>
      <fieldset className="min-w-0 space-y-1.5">
        <legend className="font-medium">Calculation mode</legend>
        <div className="grid grid-cols-3 gap-0.5 rounded-lg border border-(--card-border) bg-(--surface-well) p-0.5">
          {BOMB_CALCULATION_MODES.map((mode) => (
            <button
              type="button"
              key={mode}
              className="no-transition min-h-11 rounded-md border border-transparent px-0.5 text-xs font-semibold text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)] sm:text-sm"
              aria-pressed={bombAlert.calculationMode === mode}
              disabled={disabled}
              onClick={() => update({ calculationMode: mode })}
            >
              {modeNames[mode]}
            </button>
          ))}
        </div>
        <p className="text-xs text-secondary-wh40k">
          {modeHelp[bombAlert.calculationMode]}
        </p>
      </fieldset>
      <BombDamagePreview draft={bombAlert} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="bomb-alert-role" className="mb-1 block font-medium">
            Role to ping
          </label>
          <Input
            id="bomb-alert-role"
            inputMode="numeric"
            autoComplete="off"
            value={bombAlert.roleId}
            onChange={(e) => update({ roleId: e.target.value })}
            disabled={disabled}
            className="min-h-11 font-mono text-sm"
            placeholder="17–20 digits"
            {...check('roleId')}
          />
          <p className="mt-1 text-xs text-secondary-wh40k">
            Blank uses @everyone when role pings are active.
          </p>
        </div>
        <div>
          <label
            htmlFor="bomb-alert-webhook"
            className="mb-1 block font-medium"
          >
            Webhook URL
          </label>
          <Input
            id="bomb-alert-webhook"
            type="password"
            autoComplete="off"
            data-1p-ignore
            data-lpignore="true"
            data-bwignore="true"
            spellCheck={false}
            disabled={disabled}
            className="min-h-11 font-mono text-sm"
            value={bombAlert.webhookUrl}
            onChange={(e) => {
              setClearWebhook(false)
              update({ webhookUrl: e.target.value })
            }}
            placeholder="Paste a replacement"
            {...check('webhookUrl')}
          />
          <p
            role="status"
            className={cn(
              'mt-1 text-xs',
              clearWebhook
                ? 'font-semibold text-primary-wh40k'
                : 'text-secondary-wh40k'
            )}
          >
            {clearWebhook
              ? 'Saving removes the webhook and stops these alerts.'
              : bombAlert.webhookUrl.trim()
                ? 'Saving replaces the webhook.'
                : 'Saved URLs stay hidden. Leave blank to keep the current setting.'}
          </p>
          {controlsEnabled && (
            <button
              type="button"
              onClick={() => {
                setClearWebhook(!clearWebhook)
                update({ webhookUrl: '' })
              }}
              className="min-h-11 text-xs font-semibold underline underline-offset-4"
              disabled={savingBombAlert}
            >
              {clearWebhook ? 'Undo clear' : 'Clear saved webhook'}
            </button>
          )}
        </div>
      </div>
      {invalid && (
        <p
          id="bomb-alert-error"
          role="status"
          className="border-l-2 border-(--danger) pl-2 text-sm"
        >
          {validation.message}
        </p>
      )}
      {controlsEnabled && (
        <div className="flex flex-wrap justify-end gap-1">
          {bombAlertDirty && (
            <Button
              size="sm"
              type="button"
              variant="ghost"
              className="min-h-11"
              aria-label="Discard bomb-alert changes"
              disabled={savingBombAlert}
              onClick={discardBombAlert}
            >
              Discard
            </Button>
          )}
          <Button
            size="sm"
            type="button"
            className="min-h-11"
            onClick={handleSaveBombAlert}
            disabled={!bombAlertDirty || invalid || savingBombAlert}
          >
            {savingBombAlert ? 'Saving…' : 'Save bomb-alert settings'}
          </Button>
        </div>
      )}
    </section>
  )
}

function BombDamagePreview({ draft }: { draft: BombAlertState }) {
  const level = draft.guildLevel ? Number(draft.guildLevel) : null
  const percent = Number(draft.overkillPercent)
  if (
    (level !== null &&
      (!Number.isInteger(level) ||
        level < MIN_KNOWN_GUILD_LEVEL ||
        level > 100)) ||
    !Number.isInteger(percent) ||
    percent < 50 ||
    percent > 100
  )
    return null
  const usable = Math.floor(10 * (percent / 100))
  const range = bombDamageRangeForGuildLevel(level)
  const damage = bombDamagePerBomb(level, draft.calculationMode)
  return (
    <div
      role="status"
      className="space-y-1.5 rounded-lg border border-(--card-border) bg-(--hover-bg) p-3 tabular-nums"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold">Example with 10 bombs</span>
        <strong className="text-lg">{format(usable * damage)} HP</strong>
      </div>
      <div aria-hidden="true" className="flex gap-1">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-2 flex-1 rounded-sm',
              i < usable
                ? 'bg-accent-wh40k'
                : 'border border-(--text-secondary)'
            )}
          />
        ))}
      </div>
      <p className="text-sm">
        {usable} bombs × {format(damage)} damage · {10 - usable} in reserve
      </p>
      <p className="text-xs text-secondary-wh40k">
        {level === null
          ? 'Default range'
          : level > MAX_KNOWN_GUILD_LEVEL
            ? 'Capped at level ' + MAX_KNOWN_GUILD_LEVEL
            : 'Level ' + level}{' '}
        · {format(range.floor)}–{format(range.ceil)} per bomb
      </p>
    </div>
  )
}
