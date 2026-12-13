import { useId, type ReactNode } from 'react'
import { Switch } from '@tacticus/ui-kit'

export function AlertRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
  children
}: {
  label: string
  hint?: string
  checked: boolean
  disabled: boolean
  onChange: (enabled: boolean) => void
  children?: ReactNode
}) {
  const id = useId()
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1">
      <label
        htmlFor={id}
        className={`flex min-h-11 min-w-0 grow basis-52 items-center justify-between gap-3 py-1 sm:flex-row-reverse sm:justify-end ${disabled ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <span className="min-w-0 text-sm">
          <span className="block font-medium">{label}</span>
          {hint && (
            <span className="mt-0.5 block text-xs text-secondary-wh40k">
              {hint}
            </span>
          )}
        </span>
        <Switch
          id={id}
          aria-label={label}
          className="shrink-0 scroll-my-4 aria-[checked=false]:bg-(--card-bg) aria-[checked=false]:inset-ring-1 aria-[checked=false]:inset-ring-(--text-secondary) aria-[checked=false]:[&>span]:bg-(--text-secondary) aria-checked:[&>span]:bg-(--on-accent)"
          checked={checked}
          disabled={disabled}
          onCheckedChange={onChange}
        />
      </label>
      {children}
    </div>
  )
}

function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const extra = minutes % 60
  if (!hours) return minutes + ' min'
  if (!extra) return hours === 1 ? '1 hour' : hours + ' hours'
  return hours + ' h ' + extra + ' min'
}

export function AlertInterval({
  id,
  label,
  value,
  choices,
  onChange,
  disabled,
  repeat = false
}: {
  id: string
  label: string
  value: number
  choices: readonly number[]
  onChange: (value: number) => void
  disabled: boolean
  repeat?: boolean
}) {
  // The API also accepts intervals between the convenient presets.
  const options = choices.includes(value)
    ? choices
    : [...choices, value].sort((a, b) => a - b)
  return (
    <select
      id={id}
      aria-label={label}
      className="input-wh40k min-h-11 w-full min-w-0 max-w-full px-2 text-sm tabular-nums sm:w-auto sm:min-w-36"
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      disabled={disabled}
    >
      {options.map((amount) => (
        <option key={amount} value={amount}>
          {repeat
            ? amount === 168
              ? 'Every week'
              : 'Every ' + amount + ' hours'
            : duration(amount)}
        </option>
      ))}
    </select>
  )
}
