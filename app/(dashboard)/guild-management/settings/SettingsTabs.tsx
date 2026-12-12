'use client'

import { useRef } from 'react'
import { Plug, Shield, Eye, AlertTriangle, Flag } from 'lucide-react'
const sections = [
  { id: 'integrations', label: 'Integrations', short: 'Connect', icon: Plug },
  {
    id: 'identity',
    label: 'Identity & Branding',
    short: 'Identity',
    icon: Flag
  },
  { id: 'permissions', label: 'Role Matrix', short: 'Roles', icon: Shield },
  { id: 'privacy', label: 'Privacy Settings', short: 'Privacy', icon: Eye },
  { id: 'danger', label: 'Danger Zone', short: 'Danger', icon: AlertTriangle }
] as const
export type Area = (typeof sections)[number]['id']

export function SettingsTabs({
  active,
  change,
  dirty
}: {
  active: Area
  change: (next: Area) => void
  dirty: Area[]
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  return (
    <div
      role="tablist"
      aria-label="Settings sections"
      className="grid grid-cols-5 rounded-xl border border-(--card-border) bg-(--card-bg) p-0.5 lg:p-1"
    >
      {sections.map(({ id, label, short, icon: Icon }, i) => {
        const pending = dirty.includes(id)
        return (
          <button
            key={id}
            type="button"
            ref={(el) => {
              refs.current[i] = el
            }}
            id={'settings-tab-' + id}
            role="tab"
            aria-controls={'settings-panel-' + id}
            aria-label={
              label +
              (!label.includes(short) ? ' · ' + short : '') +
              (pending ? ', unsaved changes' : '')
            }
            aria-selected={active === id}
            tabIndex={active === id ? 0 : -1}
            className="no-transition relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold text-secondary-wh40k hover:bg-(--hover-bg) aria-selected:bg-accent-wh40k aria-selected:text-on-accent-wh40k sm:gap-1 sm:px-1 lg:flex-row lg:gap-2 lg:text-sm"
            onClick={() => change(id)}
            onKeyDown={(e) => {
              const n = sections.length
              const target =
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? n - 1
                    : e.key === 'ArrowRight'
                      ? (i + 1) % n
                      : e.key === 'ArrowLeft'
                        ? (i - 1 + n) % n
                        : null
              if (target == null) return
              e.preventDefault()
              change(sections[target]!.id)
              refs.current[target]?.focus()
            }}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{label}</span>
            {pending && (
              <span
                aria-hidden="true"
                className="absolute right-1 top-1.5 size-1.5 rounded-full bg-current"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
