'use client'

import { ChevronRight, CircleCheck, CircleMinus, Shield } from 'lucide-react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { getBossLevelFromSetAndRarity } from '@/app/lib/catalogs/rarity-set'
import { BossLink } from '@/app/components/ui/BossLink'
import type { BossAssignmentDetails, PlayerMapping } from './types'

// The lookup response is deliberately narrower than the full player record.
type ProfileRecord = Pick<PlayerMapping, 'display_name'> &
  Partial<
    Pick<
      PlayerMapping,
      | 'role'
      | 'guild_code'
      | 'primary_boss'
      | 'secondary_boss'
      | 'boss_preferences'
      | 'discord_username'
      | 'is_active'
      | 'api_key_is_valid'
      | 'created_at'
      | 'updated_at'
    >
  >
interface ProfileTabProps {
  playerMapping: ProfileRecord | null
  assignments: BossAssignmentDetails | null
  resolvedGuildCode: string
  resolvedGuildName: string
  selectedSeason: string
}

const panel =
  'min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)'
const label = 'text-xs font-medium text-secondary-wh40k'
const preferenceGroups = [
  { key: 'preferred', title: 'Preferred', icon: CircleCheck },
  { key: 'neutral', title: 'Neutral', icon: Shield },
  { key: 'avoid', title: 'Avoid', icon: CircleMinus }
] as const

function Preferences({
  preferences
}: {
  preferences: PlayerMapping['boss_preferences'] | undefined
}) {
  if (preferences === undefined)
    return (
      <p className="text-sm text-secondary-wh40k">
        Preferences aren’t available in this report.
      </p>
    )
  const pairs =
    preferences &&
    typeof preferences === 'object' &&
    !Array.isArray(preferences)
      ? Object.entries(preferences)
      : []
  const groups = preferenceGroups.map((group) => ({
    ...group,
    targets: pairs
      .filter(([, state]) => group.key === state)
      .map(([key]) => ({
        key,
        // A prime may share a prefix with its main boss. Preserve the prime's name.
        name: key.startsWith('side_')
          ? key.slice(5)
          : getBossDisplayName(key.replace(/^main_/, ''))
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }))
  if (!groups.some((g) => g.targets.length))
    return (
      <p className="text-sm text-secondary-wh40k">
        No boss preferences recorded for this player.
      </p>
    )
  return (
    <div className="grid gap-3 text-sm sm:grid-cols-3">
      {groups.map(({ key, title, targets, icon: Icon }) => (
        <div className="min-w-0" key={key}>
          <h4 className="flex items-center gap-1.5 font-semibold">
            <Icon aria-hidden className="size-4" />
            {title}
            <span className={label}>{targets.length}</span>
          </h4>
          {targets.length ? (
            <ul className="mt-1 space-y-1">
              {targets.map((target) => (
                <li
                  key={target.key}
                  className="flex items-baseline gap-1.5 wrap-anywhere"
                >
                  <span>{target.name}</span>
                  {target.key.startsWith('side_') && (
                    <span className={label}>Prime</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className={'mt-1 ' + label}>None</p>
          )}
        </div>
      ))}
    </div>
  )
}

function dateLabel(value: string | null | undefined, mounted: boolean) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Unknown'
  return mounted ? new Date(value).toLocaleDateString() : '—'
}

export function ProfileTab({
  playerMapping: player,
  assignments,
  resolvedGuildCode,
  resolvedGuildName,
  selectedSeason
}: ProfileTabProps) {
  const mounted = useHasMounted()
  const guild =
    resolvedGuildName ||
    formatGuildDisplayLabel(
      { guild_code: player?.guild_code ?? resolvedGuildCode },
      resolvedGuildCode
    )
  const role = player?.role?.toLowerCase()
  const status =
    player?.is_active == null
      ? 'Unknown'
      : player.is_active
        ? 'Active'
        : 'Inactive'
  const slots = [
    {
      title: 'Primary',
      name: assignments?.primary?.name || player?.primary_boss,
      entry: assignments?.primary
    },
    {
      title: 'Secondary',
      name: assignments?.secondary?.name || player?.secondary_boss,
      entry: assignments?.secondary
    }
  ]
  if (!player && !assignments)
    return (
      <p className={panel + ' text-sm'}>
        No player profile is available for this report.
      </p>
    )
  return (
    <div className="space-y-(--kit-gap) text-primary-wh40k">
      {player && (
        <section className={panel} aria-label="Player profile">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-lg font-semibold wrap-anywhere">
                {player.display_name}
              </h3>
              <p className="text-sm wrap-anywhere text-secondary-wh40k">
                {guild}
                {player.discord_username && <> · @{player.discord_username}</>}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {role && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-(--card-border) px-2 py-1 font-medium">
                  <Shield aria-hidden className="size-4" />
                  {role.charAt(0).toUpperCase() + role.slice(1)}
                </span>
              )}
              {player.api_key_is_valid === true && (
                <span className="text-xs font-medium">API linked</span>
              )}
            </div>
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-(--card-border) pt-2 text-sm tabular-nums">
            <div>
              <dt className={label}>Status</dt>
              <dd>{status}</dd>
            </div>
            <div>
              <dt className={label}>Record created</dt>
              <dd className="wrap-anywhere">
                {dateLabel(player.created_at, mounted)}
              </dd>
            </div>
            <div>
              <dt className={label}>Last updated</dt>
              <dd className="wrap-anywhere">
                {dateLabel(player.updated_at, mounted)}
              </dd>
            </div>
          </dl>
        </section>
      )}
      <section className={panel}>
        <h3 className="mb-2 text-base font-semibold">Assignments</h3>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          {slots.map(({ title, name, entry }) =>
            name ? (
              <div
                key={title}
                className="relative min-w-0 rounded-lg border border-(--card-border) hover:bg-(--hover-bg)"
              >
                <BossLink
                  bossName={name}
                  season={selectedSeason}
                  showPortrait
                  portraitVariant="portrait"
                  portraitSize="medium"
                  className="flex min-w-0 items-center rounded-lg p-1.5 pr-5"
                >
                  <span className="block min-w-0">
                    <span className={'block ' + label}>{title}</span>
                    <span className="block text-base font-semibold wrap-anywhere">
                      {getBossDisplayName(name)}
                    </span>
                    {entry && (
                      <span className={label}>
                        {getBossLevelFromSetAndRarity(entry.set, entry.rarity)}{' '}
                        · {entry.rarity}
                      </span>
                    )}
                  </span>
                </BossLink>
                <ChevronRight
                  className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-secondary-wh40k"
                  aria-hidden
                />
              </div>
            ) : (
              <div
                key={title}
                className="flex flex-col justify-center rounded-lg border border-dashed border-(--card-border) p-3"
              >
                <span className={label}>{title}</span>
                <span className="text-sm">
                  {player ? 'Not assigned' : 'Unavailable'}
                </span>
              </div>
            )
          )}
        </div>
      </section>
      <section className={panel}>
        <h3 className="mb-2 text-base font-semibold">Boss preferences</h3>
        <Preferences preferences={player?.boss_preferences} />
      </section>
    </div>
  )
}
