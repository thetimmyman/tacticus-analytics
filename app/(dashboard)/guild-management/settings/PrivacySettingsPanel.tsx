import {
  Eye,
  EyeOff,
  UserX,
  Shuffle,
  AlertTriangle,
  RefreshCw,
  Check
} from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import {
  ANONYMOUS_PLAYER_LABEL,
  type ExplorePrivacyMode,
  type ExplorePrivacyModes
} from '@tacticus/app-core/explore-privacy'
import {
  MIN_OBFUSCATION_PERCENT,
  MAX_OBFUSCATION_PERCENT
} from '@tacticus/app-core/privacy'
import { SnapPointSlider } from '@/app/components/ui'

const options = [
  {
    id: 'public',
    title: 'Show all',
    hint: 'Show names, damage and prime encounters.',
    icon: Eye
  },
  {
    id: 'hide_primes',
    title: 'Hide prime bosses',
    hint: 'Show only main boss encounters.',
    icon: EyeOff
  },
  {
    id: 'hide_players',
    title: 'Hide player names',
    hint: 'Replace names with “' + ANONYMOUS_PLAYER_LABEL + '”.',
    icon: UserX
  },
  {
    id: 'obfuscate_values',
    title: 'Approximate damage',
    hint: 'Vary public damage values by a percentage.',
    icon: Shuffle
  },
  {
    id: 'hide_all',
    title: 'Hide guild',
    hint: 'Remove this guild from public results.',
    icon: AlertTriangle
  }
] as const

interface PrivacySettingsPanelProps {
  explorePrivacyMode: ExplorePrivacyModes
  onExplorePrivacyModeChange: (modes: ExplorePrivacyModes) => void
  obfuscationPercent: number
  onObfuscationPercentChange: (value: number) => void
  disabled?: boolean
  onExploreCacheSync?: () => void
  hasPendingChanges?: boolean
  exploreCacheSyncing?: boolean
}

export function PrivacySettingsPanel({
  explorePrivacyMode,
  onExplorePrivacyModeChange,
  obfuscationPercent,
  onObfuscationPercentChange,
  disabled = false,
  onExploreCacheSync,
  hasPendingChanges = false,
  exploreCacheSyncing = false
}: PrivacySettingsPanelProps) {
  function toggle(option: ExplorePrivacyMode) {
    if (disabled) return
    if (option === 'public' || option === 'hide_all') {
      onExplorePrivacyModeChange(
        option === 'public' || explorePrivacyMode.includes('hide_all')
          ? ['public']
          : ['hide_all']
      )
      return
    }
    const partial = explorePrivacyMode.filter(
      (id) => id !== 'public' && id !== 'hide_all'
    )
    const next = explorePrivacyMode.includes(option)
      ? partial.filter((id) => id !== option)
      : [...partial, option]
    onExplorePrivacyModeChange(next.length ? next : ['public'])
  }
  const percent = Math.min(
    MAX_OBFUSCATION_PERCENT,
    Math.max(MIN_OBFUSCATION_PERCENT, obfuscationPercent)
  )
  // Preserve older values between steps so the readout matches the saved setting.
  const snaps = [...new Set([1, 5, 10, 15, 20, 25, 30, percent])].sort(
    (a, b) => a - b
  )
  const approximate = explorePrivacyMode.includes('obfuscate_values')
  const hidden = explorePrivacyMode.includes('hide_all')
  const anonymous = explorePrivacyMode.includes('hide_players')
  const primes = explorePrivacyMode.includes('hide_primes')
  return (
    <>
      <div className="grid items-start gap-(--kit-pad) lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div
          role="group"
          aria-label="Public visibility"
          className="space-y-1.5"
        >
          {options.map(({ id, title, hint, icon: Icon }) => {
            const selected = explorePrivacyMode.includes(id)
            return (
              <div key={id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => toggle(id)}
                  className="no-transition flex min-h-11 w-full scroll-mt-40 items-center gap-2.5 rounded-lg border border-(--card-border) p-2.5 text-left hover:bg-(--hover-bg) aria-pressed:border-(--accent) aria-pressed:bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]"
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-xs leading-4 text-secondary-wh40k">
                      {hint}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={
                      'grid size-5 shrink-0 place-items-center rounded-md border ' +
                      (selected
                        ? 'border-transparent bg-accent-wh40k text-on-accent-wh40k'
                        : 'border-current text-secondary-wh40k')
                    }
                  >
                    {selected && <Check className="size-4" />}
                  </span>
                </button>
                {id === 'obfuscate_values' && approximate && (
                  <fieldset
                    className="my-3 min-w-0"
                    disabled={disabled}
                    aria-disabled={disabled}
                  >
                    <legend className="text-xs font-semibold">
                      Damage variation
                    </legend>
                    <SnapPointSlider
                      snaps={snaps}
                      value={percent}
                      onChange={onObfuscationPercentChange}
                      accent="accent"
                      disabled={disabled}
                      formatValue={(v) => '±' + v + '%'}
                      formatSnap={(v) => String(v)}
                      ariaLabel="Obfuscation percent"
                    />
                  </fieldset>
                )}
              </div>
            )
          })}
        </div>
        <div className="space-y-(--kit-pad)">
          <div
            role="status"
            className="rounded-xl border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary-wh40k">
              {hasPendingChanges ? 'After saving' : 'Public view'}
            </h3>
            <p className="my-1 text-base font-semibold">
              {hidden
                ? 'Hidden'
                : anonymous || primes || approximate
                  ? 'Limited details'
                  : 'Full details'}
            </p>
            {hidden ? (
              <p className="text-sm">
                Visitors won’t see your guild in public results.
              </p>
            ) : (
              <dl className="mt-2 space-y-1.5">
                {[
                  ['Players', anonymous ? 'Anonymous' : 'Names visible'],
                  ['Encounters', primes ? 'Main bosses only' : 'All bosses'],
                  [
                    'Damage',
                    approximate ? 'Varies by ±' + percent + '%' : 'Exact'
                  ]
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex flex-wrap justify-between gap-1"
                  >
                    <dt className="text-secondary-wh40k">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <p className="text-sm text-secondary-wh40k">
            Combine individual filters or choose Show all or Hide guild to
            replace them. Your guild’s internal reports stay the same.
          </p>
        </div>
      </div>
      {onExploreCacheSync && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-(--kit-pad)">
          <p className="min-w-0 flex-1 basis-64 text-sm text-secondary-wh40k">
            {hasPendingChanges
              ? 'Save your changes to update public pages.'
              : 'Public pages refresh after saving. If they still show old data, refresh them here.'}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={onExploreCacheSync}
            disabled={hasPendingChanges || disabled || exploreCacheSyncing}
            className="min-h-11 w-full gap-2 text-sm sm:w-auto"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            {exploreCacheSyncing ? 'Refreshing…' : 'Refresh public pages'}
          </Button>
        </div>
      )}
    </>
  )
}
