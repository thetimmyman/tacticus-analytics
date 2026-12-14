'use client'

import Link from 'next/link'
import { Button, Chip, Panel, Skeleton } from '@tacticus/ui-kit'
import { Bell, LoaderCircle, Save } from 'lucide-react'
import { useTokenAlertSettings } from './useTokenAlertSettings'
import type { TokenAlertPrefs } from './token-alert-settings-model'
import { AlertRow, AlertInterval } from './AlertControls'
import { QuietHours } from './QuietHours'

const fullIntervals = [15, 30, 60, 90, 120, 180, 240, 360, 480, 720]
const burnIntervals = [15, 30, 60, 90, 120, 180, 240, 360]
const bombIntervals = [15, 30, 60, 120, 180, 240, 360, 480, 720, 960]
const repeatIntervals = [11, 12, 24, 48, 72, 168]

function alertCount(draft: TokenAlertPrefs) {
  return [
    draft.alert_on_full,
    draft.alert_before_full,
    draft.alert_before_burn,
    draft.alert_on_token_gained,
    draft.alert_on_bomb_ready,
    draft.alert_before_bomb_ready,
    draft.alert_before_quiet_hours
  ].filter(Boolean).length
}

function LinkDiscord() {
  return (
    <a
      href="#connected-accounts"
      className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-(--card-border) px-3 py-2 text-sm font-semibold hover:inset-ring-2"
    >
      Link Discord
    </a>
  )
}

function BotSetup({ canSetupBot }: { canSetupBot: boolean }) {
  return (
    <div className="space-y-2 text-sm">
      <p>
        Discord can only deliver alerts if you share a server with the Tacticus
        Analytics bot.
      </p>
      {canSetupBot ? (
        <Link
          href="/guild-management/settings"
          className="inline-flex min-h-11 items-center rounded-md bg-accent-wh40k px-3 py-2 font-medium text-on-accent-wh40k hover:inset-ring-2"
        >
          Set up the Tacticus Analytics Discord bot
        </Link>
      ) : (
        <p className="font-medium">
          Ask your guild leader to set up the Tacticus Analytics Discord bot.
        </p>
      )}
    </div>
  )
}

const title = (
  <span className="flex items-center gap-2">
    <Bell className="size-4 shrink-0" aria-hidden="true" />
    Token alert DMs
  </span>
)

export function TokenAlertSettings() {
  const {
    loading,
    loadFailed,
    reload,
    available,
    linked,
    dmBlocked,
    botInstalled,
    canSetupBot,
    draft,
    setDraft,
    saving,
    error,
    success,
    needsLink,
    showBombDetails,
    quietHoursOn,
    fullRepeatEnabled,
    canSave,
    setBombsGroup,
    setQuietHours,
    handleSave,
    dirty,
    discard
  } = useTokenAlertSettings()

  if (loading)
    return (
      <Panel title={title} headingLevel={2} className="only:col-span-full">
        <div role="status" aria-label="Loading reminders">
          <Skeleton className="h-36 w-full rounded-lg" />
        </div>
      </Panel>
    )
  if (loadFailed)
    return (
      <Panel title={title} headingLevel={2} className="only:col-span-full">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm">
            Could not load your alert settings.
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 text-sm"
            onClick={reload}
          >
            Try again
          </Button>
        </div>
      </Panel>
    )
  if (!available) return null
  if (!botInstalled)
    return (
      <Panel title={title} headingLevel={2} className="only:col-span-full">
        <BotSetup canSetupBot={canSetupBot} />
      </Panel>
    )

  const disabled = !linked || saving
  function update(fields: Partial<TokenAlertPrefs>) {
    setDraft((current) => ({ ...current, ...fields }))
  }
  const count = alertCount(draft)
  return (
    <Panel
      title={title}
      headingLevel={2}
      className="only:col-span-full"
      meta="Get Discord reminders about your raid tokens and bombs."
      actions={
        <Chip
          tone={
            !linked || dmBlocked || needsLink
              ? 'warn'
              : count
                ? 'good'
                : 'neutral'
          }
        >
          {!linked || needsLink
            ? 'Link Discord'
            : dmBlocked
              ? 'DMs blocked'
              : count === 0
                ? 'Off'
                : count === 1
                  ? '1 reminder'
                  : count + ' reminders'}
        </Chip>
      }
    >
      {!linked && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) bg-(--warning-bg) p-3 text-sm">
          <span>Link your Discord account to enable token alert DMs.</span>
          <LinkDiscord />
        </div>
      )}
      {dmBlocked && (
        <p className="mb-2 rounded-lg border border-(--danger) bg-(--error-bg) p-3 text-sm">
          We couldn’t DM you. Allow direct messages from server members in
          Discord, then save to retry.
        </p>
      )}

      <div className="divide-y divide-(--card-border)">
        <AlertRow
          label="Alert when tokens are full"
          checked={draft.alert_on_full}
          onChange={(next) =>
            update({
              alert_on_full: next,
              alert_on_full_repeat_hours: next
                ? draft.alert_on_full_repeat_hours
                : null
            })
          }
          disabled={disabled}
        />
        <AlertRow
          label="Repeat reminders while still full"
          hint={
            draft.alert_on_full ? undefined : 'Turn on full-token alerts first.'
          }
          checked={fullRepeatEnabled}
          onChange={(next) =>
            update({ alert_on_full_repeat_hours: next ? 11 : null })
          }
          disabled={disabled || !draft.alert_on_full}
        >
          {fullRepeatEnabled && (
            <AlertInterval
              id="token-alert-full-repeat-hours"
              label="Repeat reminder cadence"
              choices={repeatIntervals}
              value={draft.alert_on_full_repeat_hours ?? 11}
              repeat
              onChange={(alert_on_full_repeat_hours) =>
                update({ alert_on_full_repeat_hours })
              }
              disabled={disabled || !draft.alert_on_full}
            />
          )}
        </AlertRow>
        <AlertRow
          label="Warn me before capping"
          checked={draft.alert_before_full}
          onChange={(alert_before_full) => update({ alert_before_full })}
          disabled={disabled}
        >
          <AlertInterval
            id="token-alert-minutes"
            label="Time before capping"
            value={draft.alert_before_full_minutes}
            choices={fullIntervals}
            onChange={(alert_before_full_minutes) =>
              update({ alert_before_full_minutes })
            }
            disabled={disabled || !draft.alert_before_full}
          />
        </AlertRow>
        <AlertRow
          label="Warn me before burning a token"
          hint="Spend a token before you miss the next one."
          checked={draft.alert_before_burn}
          onChange={(alert_before_burn) => update({ alert_before_burn })}
          disabled={disabled}
        >
          <AlertInterval
            id="token-alert-burn-minutes"
            label="Time before burning a token"
            value={draft.alert_before_burn_minutes}
            choices={burnIntervals}
            onChange={(alert_before_burn_minutes) =>
              update({ alert_before_burn_minutes })
            }
            disabled={disabled || !draft.alert_before_burn}
          />
        </AlertRow>
        <AlertRow
          label="Alert on every token gained"
          checked={draft.alert_on_token_gained}
          onChange={(alert_on_token_gained) =>
            update({ alert_on_token_gained })
          }
          disabled={disabled}
        />

        <div className={showBombDetails ? 'pb-2' : ''}>
          <AlertRow
            label="Also alert me about bombs"
            checked={showBombDetails}
            onChange={setBombsGroup}
            disabled={disabled}
          />
          {showBombDetails && (
            <div className="divide-y divide-(--card-border) rounded-lg border border-(--card-border) bg-(--bg-secondary) px-3">
              <AlertRow
                label="When a bomb is ready"
                checked={draft.alert_on_bomb_ready}
                onChange={(alert_on_bomb_ready) =>
                  update({ alert_on_bomb_ready })
                }
                disabled={disabled}
              />
              <AlertRow
                label="Before a bomb is ready"
                checked={draft.alert_before_bomb_ready}
                onChange={(alert_before_bomb_ready) =>
                  update({ alert_before_bomb_ready })
                }
                disabled={disabled}
              >
                <AlertInterval
                  id="bomb-alert-minutes"
                  label="Time before a bomb is ready"
                  value={draft.alert_before_bomb_ready_minutes}
                  choices={bombIntervals}
                  onChange={(alert_before_bomb_ready_minutes) =>
                    update({ alert_before_bomb_ready_minutes })
                  }
                  disabled={disabled || !draft.alert_before_bomb_ready}
                />
              </AlertRow>
            </div>
          )}
        </div>
        <div>
          <AlertRow
            label="Quiet hours"
            hint="Pause reminders on a daily schedule."
            checked={quietHoursOn}
            onChange={setQuietHours}
            disabled={disabled}
          />
          {quietHoursOn && (
            <QuietHours draft={draft} update={update} disabled={disabled} />
          )}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-3">
        {error ? (
          <div
            role="alert"
            className="flex min-w-0 flex-wrap items-center gap-2 text-sm wrap-anywhere"
          >
            <span>{error}</span>
            {needsLink && <LinkDiscord />}
          </div>
        ) : (
          <span role="status" className="text-sm text-secondary-wh40k">
            {saving ? 'Saving…' : (success ?? (dirty ? 'Unsaved changes' : ''))}
          </span>
        )}
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          {dirty && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              disabled={saving}
              onClick={discard}
            >
              Discard changes
            </Button>
          )}
          <Button
            type="button"
            className="min-h-11 gap-2 text-sm"
            onClick={() => void handleSave()}
            disabled={!canSave || saving}
          >
            {saving ? (
              <LoaderCircle
                className="size-4 motion-safe:animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            Save alerts
          </Button>
        </div>
      </div>
    </Panel>
  )
}
