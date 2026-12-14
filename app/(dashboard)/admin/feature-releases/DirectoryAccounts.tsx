'use client'

import { useState } from 'react'
import {
  Ban,
  Beaker,
  CheckSquare,
  Square,
  ShieldCheck,
  Zap
} from 'lucide-react'
import { Button, Chip } from '@tacticus/ui-kit'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { AccessReview, type AccessNotice } from './AccessReview'
import type { DirectoryUser } from './useAdminDirectory'
import type { Guild, UserResult } from './user-manager-shared'

export function guildLabel(guild: Guild) {
  return formatGuildDisplayLabel(
    { display_name: guild.guild_name },
    guild.guild_code
  )
}

function AccountFace({ user, name }: { user: DirectoryUser; name: string }) {
  const [missing, setMissing] = useState(false)
  return (
    <span
      aria-hidden="true"
      className="hidden size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-(--card-border) bg-(--bg-secondary) text-xs font-bold uppercase text-primary-wh40k sm:grid"
    >
      {user.avatar_url && !missing ? (
        <img
          src={user.avatar_url}
          width={36}
          height={36}
          alt=""
          loading="lazy"
          onError={() => setMissing(true)}
        />
      ) : (
        Array.from(name.trim()).slice(0, 2).join('')
      )}
    </span>
  )
}

function AccountAccess({ user }: { user: DirectoryUser }) {
  if (!user.user_id)
    return <span className="text-xs text-secondary-wh40k">No account</span>
  return (
    <div className="flex flex-wrap gap-1">
      {user.is_app_admin && (
        <Chip
          tone="accent"
          icon={<ShieldCheck className="size-3" aria-hidden="true" />}
        >
          App admin
        </Chip>
      )}
      {user.is_alpha_tester && (
        <Chip icon={<Beaker className="size-3" aria-hidden="true" />}>
          Alpha
        </Chip>
      )}
      {user.is_beta_tester && (
        <Chip icon={<Zap className="size-3" aria-hidden="true" />}>Beta</Chip>
      )}
      {!user.is_app_admin && !user.is_alpha_tester && !user.is_beta_tester && (
        <Chip>Standard</Chip>
      )}
    </div>
  )
}

interface AccountsProps {
  users: DirectoryUser[]
  guilds: Guild[]
  entireGuild: boolean
  onBanUser: (user: UserResult) => void
  onResult: (notice: AccessNotice) => void
}

export function DirectoryAccounts({
  users,
  guilds,
  entireGuild,
  onBanUser,
  onResult
}: AccountsProps) {
  const [checked, setChecked] = useState(new Set<string>())
  const [reviewing, setReviewing] = useState(false)
  const labels = new Map(
    guilds.map((guild) => [guild.guild_code, guildLabel(guild)])
  )
  const accounts = new Map(
    users.flatMap((user) =>
      user.user_id ? [[user.user_id, user] as const] : []
    )
  )
  const selected = Array.from(accounts.values()).filter(
    (user) => user.user_id && checked.has(user.user_id)
  )
  const allSelected = accounts.size > 0 && selected.length === accounts.size
  const SelectIcon = allSelected ? CheckSquare : Square
  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  return (
    <div className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg)">
      {accounts.size > 0 && (
        <div className="z-20 flex min-h-12 flex-wrap items-center justify-between gap-x-2 rounded-t-xl border-b border-(--card-border) bg-(--dropdown-bg-solid) px-1 py-1 text-sm [@media(min-height:42rem)]:sticky top-[calc(3rem+env(safe-area-inset-top))] xl:top-16 sm:px-2">
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 font-medium hover:bg-(--hover-bg)"
            onClick={() =>
              setChecked(allSelected ? new Set() : new Set(accounts.keys()))
            }
          >
            <SelectIcon className="size-4 shrink-0" aria-hidden="true" />
            {allSelected
              ? 'Clear selection'
              : entireGuild
                ? 'Select guild accounts'
                : 'Select page'}
          </button>
          {selected.length ? (
            <Button
              className="min-h-11 gap-2 px-2! text-sm"
              onClick={() => setReviewing(true)}
            >
              <ShieldCheck
                className="hidden size-4 shrink-0 sm:block"
                aria-hidden="true"
              />{' '}
              Review {selected.length}
            </Button>
          ) : (
            <span className="mr-2 hidden text-xs text-secondary-wh40k sm:inline">
              Select accounts to change access
            </span>
          )}
        </div>
      )}
      <ul aria-label="User results" className="divide-y divide-(--card-border)">
        {users.map((user) => {
          const id = user.user_id
          const selectedHere = Boolean(id && checked.has(id))
          const name =
            user.display_name || user.username || user.email || 'Unnamed player'
          const guild = user.guild_code
            ? (labels.get(user.guild_code) ??
              formatGuildDisplayLabel(null, user.guild_code))
            : user.source === 'auth_only'
              ? 'No player profile'
              : 'No guild'
          return (
            <li
              key={user.id ?? id}
              className={`grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-1 gap-y-1 p-1 text-sm sm:grid-cols-[2.75rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_5rem] sm:gap-x-3 sm:px-2 sm:py-2 ${selectedHere ? 'bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] inset-ring-1 inset-ring-(--accent)' : 'hover:bg-(--hover-bg)'}`}
            >
              <div className="row-span-3 self-start sm:row-span-1 sm:self-center">
                {id && (
                  <label className="relative grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-(--hover-bg) focus-within:ring-2 focus-within:ring-(--accent)">
                    <input
                      type="checkbox"
                      aria-label={
                        'Select ' +
                        name +
                        (user.email ? ' (' + user.email + ')' : '')
                      }
                      className="absolute inset-0 size-11 scroll-mt-32 cursor-pointer opacity-0"
                      checked={selectedHere}
                      onChange={() => toggle(id)}
                    />
                    {selectedHere ? (
                      <CheckSquare
                        className="pointer-events-none size-5 text-(--accent)"
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="pointer-events-none size-5 text-secondary-wh40k"
                        aria-hidden="true"
                      />
                    )}
                  </label>
                )}
              </div>
              <div className="col-span-2 flex min-w-0 items-center gap-2 pr-2 pt-1.5 sm:col-span-1 sm:py-0">
                <AccountFace user={user} name={name} />
                <div className="min-w-0 wrap-anywhere">
                  <div className="flex flex-wrap items-center gap-x-1.5">
                    <strong className="font-semibold">{name}</strong>
                    {user.is_self && <Chip>You</Chip>}
                  </div>
                  {id && (
                    <p className="text-xs leading-5 text-secondary-wh40k">
                      {user.email || 'No email available'}
                    </p>
                  )}
                  {user.discord_username && (
                    <p className="text-xs text-secondary-wh40k">
                      Discord · {user.discord_username}
                    </p>
                  )}
                </div>
              </div>
              <div className="col-start-2 min-w-0 wrap-anywhere text-xs sm:col-start-auto sm:text-sm">
                <span className="font-medium">{guild}</span>
                {user.role && (
                  <span className="ml-1.5 capitalize text-secondary-wh40k sm:ml-0 sm:block sm:text-xs">
                    {user.role}
                  </span>
                )}
              </div>
              <div className="col-start-2 pb-2 sm:col-start-auto sm:pb-0">
                <AccountAccess user={user} />
              </div>
              <div className="col-start-3 row-span-2 row-start-2 justify-self-end sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                {id && !user.is_app_admin && (
                  <Button
                    variant="ghost"
                    onClick={() => onBanUser(user)}
                    aria-label={'Ban ' + name}
                    className="min-h-11 min-w-11 scroll-mt-32 gap-1 px-2! text-sm"
                  >
                    <Ban className="size-4 shrink-0" aria-hidden="true" />
                    <span>Ban</span>
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {reviewing && (
        <AccessReview
          users={selected}
          onClose={() => setReviewing(false)}
          onResult={onResult}
        />
      )}
    </div>
  )
}
