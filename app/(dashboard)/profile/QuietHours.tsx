import { Moon } from 'lucide-react'
import { AlertRow, AlertInterval } from './AlertControls'
import {
  DEFAULT_QUIET_END,
  DEFAULT_QUIET_START,
  detectTimeZone,
  type TokenAlertPrefs
} from './token-alert-settings-model'

const hours = Array.from({ length: 24 }, (_, hour) => hour)
const leadTimes = [15, 30, 45, 60, 90, 120, 180]
function labelHour(hour: number) {
  return (hour % 12 || 12) + ':00 ' + (hour < 12 ? 'AM' : 'PM')
}
function Hour({
  label,
  value,
  onChange,
  disabled
}: {
  label: string
  value: number
  onChange: (hour: number) => void
  disabled: boolean
}) {
  return (
    <label className="block min-w-0 text-xs font-medium text-secondary-wh40k">
      {label}
      <select
        value={value}
        disabled={disabled}
        aria-label={label}
        className="input-wh40k mt-1 min-h-11 w-full min-w-0 px-2 text-sm tabular-nums [--select-arrow-space:1.5rem] [background-position:right_4px_center] [background-size:16px_16px]"
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {hours.map((hour) => (
          <option key={hour} value={hour}>
            {labelHour(hour)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function QuietHours({
  draft,
  disabled,
  update
}: {
  draft: TokenAlertPrefs
  disabled: boolean
  update: (fields: Partial<TokenAlertPrefs>) => void
}) {
  const start = draft.quiet_hours_start ?? DEFAULT_QUIET_START
  const end = draft.quiet_hours_end ?? DEFAULT_QUIET_END
  const stored = draft.quiet_hours_timezone
  const device = detectTimeZone()
  const length = (end - start + 24) % 24
  return (
    <div className="min-w-0 space-y-2.5 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3">
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <Hour
          label="From"
          value={start}
          disabled={disabled}
          onChange={(hour) => update({ quiet_hours_start: hour })}
        />
        <Hour
          label="Until"
          value={end}
          disabled={disabled}
          onChange={(hour) => update({ quiet_hours_end: hour })}
        />
      </div>
      {length === 0 ? (
        <p
          role="alert"
          className="rounded-md border border-(--danger) bg-(--error-bg) p-2 text-sm"
        >
          Pick two different times for quiet hours.
        </p>
      ) : (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
            <span
              className="inline-flex items-center gap-1 font-semibold"
              aria-live="polite"
            >
              <Moon aria-hidden="true" className="size-3.5" />
              {length} {length === 1 ? 'hour' : 'hours'} quiet
              {end < start ? ' overnight' : ''}
            </span>
            <span className="min-w-0 wrap-anywhere text-secondary-wh40k">
              {stored}
            </span>
          </div>
          <div aria-hidden="true">
            <div className="flex h-3 gap-px overflow-hidden rounded-sm">
              {hours.map((hour) => {
                const quiet = (hour - start + 24) % 24 < length
                return (
                  <span
                    key={hour}
                    className={`min-w-0 flex-1 ${quiet ? 'bg-(--accent)' : 'bg-(--card-border)'}`}
                  />
                )
              })}
            </div>
            <div className="mt-1 flex justify-between text-xs text-secondary-wh40k">
              <span>Midnight</span>
              <span>Noon</span>
              <span>Midnight</span>
            </div>
          </div>
        </div>
      )}
      {!stored && (
        <p role="alert" className="text-sm">
          Choose a time zone before saving.
        </p>
      )}
      {((device && stored !== device) || !stored) && (
        <button
          type="button"
          className="flex min-h-11 items-center py-1 text-left text-sm font-medium wrap-anywhere underline underline-offset-2"
          onClick={() => update({ quiet_hours_timezone: device || 'UTC' })}
          disabled={disabled}
        >
          {device ? 'Use this device’s time zone (' + device + ')' : 'Use UTC'}
        </button>
      )}
      <p className="text-xs text-secondary-wh40k">
        Token and bomb reminders wait until quiet hours end. Alerts for newly
        gained tokens are skipped.
      </p>
      <AlertRow
        label="Warn me before the quiet window starts"
        hint="Only if you’re full or will fill up during quiet hours."
        checked={draft.alert_before_quiet_hours}
        onChange={(alert_before_quiet_hours) =>
          update({ alert_before_quiet_hours })
        }
        disabled={disabled}
      >
        <AlertInterval
          id="pre-quiet-minutes"
          label="Time before quiet hours start"
          value={draft.alert_before_quiet_hours_minutes}
          choices={leadTimes}
          disabled={disabled || !draft.alert_before_quiet_hours}
          onChange={(alert_before_quiet_hours_minutes) =>
            update({ alert_before_quiet_hours_minutes })
          }
        />
      </AlertRow>
    </div>
  )
}
