'use client'

import { useRef, useState, type RefObject } from 'react'
import {
  CircleCheck,
  TriangleAlert,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  UserSearch,
  X
} from 'lucide-react'
import { Button, Input, Panel } from '@tacticus/ui-kit'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { GAME_ROLES, type UserResult } from './user-manager-shared'
import {
  initialFilters,
  useAdminDirectory,
  type DirectoryFilters
} from './useAdminDirectory'
import { guildLabel } from './admin-guilds'
import { DirectoryAccounts } from './DirectoryAccounts'
import type { AccessNotice } from './AccessReview'

const field =
  'min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base text-primary-wh40k sm:text-sm'
const iconButton = 'min-h-11 size-11 shrink-0 px-0!'
const numbers = new Intl.NumberFormat('en-US')
interface Props {
  query: RefObject<HTMLInputElement | null>
  filters: DirectoryFilters
  setFilters: (filters: DirectoryFilters) => void
  onBanUser: (user: UserResult) => void
}

export function UserManagerSearchTab({
  query,
  filters,
  setFilters,
  onBanUser
}: Props) {
  const [notice, setNotice] = useState<AccessNotice | null>(null)
  const { results, guilds, hint, limit, entireGuild } =
    useAdminDirectory(filters)
  const heading = useRef<HTMLHeadingElement>(null)
  const message = useRef<HTMLDivElement>(null)
  const { guild, role, account, offset } = filters
  const data = results.data
  const active = [role, account].filter(Boolean).length
  const narrowed = active + Number(!!guild) + Number(!!filters.query)
  const scoped = guild || role || account === 'false'
  const end = offset + (data?.users.length ?? 0)
  const unavailableGuild =
    !!guild && !guilds.data?.some((row) => row.guild_code === guild)
  function change(patch: Partial<DirectoryFilters>) {
    setNotice(null)
    setFilters({ ...filters, offset: 0, ...patch })
  }
  function reset() {
    change(initialFilters)
    query.current?.focus()
  }
  function goTo(next: number) {
    change({ offset: next })
    heading.current?.focus()
    heading.current?.scrollIntoView?.({ block: 'start' })
  }
  function complete(outcome: AccessNotice) {
    setNotice(outcome)
    results.refresh()
    requestAnimationFrame(() => {
      message.current?.focus()
      message.current?.scrollIntoView?.({ block: 'center' })
    })
  }

  return (
    <div className="space-y-(--kit-gap)">
      <Panel flush>
        <div className="space-y-2 px-(--kit-pad) pb-(--kit-pad) pt-1.5">
          <div className="flex flex-wrap items-center gap-x-1 sm:gap-x-2">
            <h2
              ref={heading}
              tabIndex={-1}
              className="mr-auto flex scroll-mt-20 items-center gap-2 text-base font-semibold max-sm:sr-only"
            >
              <UserSearch
                aria-hidden="true"
                className="size-5 text-(--accent)"
              />
              User directory
            </h2>
            <span
              role="status"
              className="text-sm font-medium tabular-nums text-secondary-wh40k max-sm:mr-auto"
            >
              {data &&
                data.users.length > 0 &&
                `${numbers.format(offset + 1)}–${numbers.format(end)} of ${numbers.format(data.total)}`}
            </span>
            {(!!offset || (data && end < data.total)) && (
              <div className="flex gap-1">
                <Button
                  variant="outline"
                  aria-label="Previous page"
                  className={iconButton}
                  disabled={!offset || !data}
                  onClick={() => goTo(Math.max(0, offset - limit))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="outline"
                  aria-label="Next page"
                  className={iconButton}
                  disabled={!data || end >= data.total}
                  onClick={() => goTo(end)}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            )}
            <Button
              variant="ghost"
              className={iconButton}
              aria-label="Refresh users"
              disabled={!!hint}
              onClick={() => {
                results.refresh()
                guilds.refresh()
              }}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
            </Button>
          </div>
          <FilterBar
            inlineSearch
            search={
              <div className="relative min-w-0 flex-[3_1_14rem]">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                />
                <Input
                  aria-label="Search users"
                  ref={query}
                  type="search"
                  autoComplete="off"
                  className="min-h-11 pl-9! text-base placeholder:opacity-100! sm:text-sm"
                  maxLength={128}
                  placeholder="Name, Discord, ID or email"
                  value={filters.query}
                  onChange={(e) => change({ query: e.target.value })}
                />
              </div>
            }
            primaryFilters={
              <select
                aria-label="Guild"
                className={field + ' flex-[2_1_10rem]'}
                value={guild}
                onChange={(e) => change({ guild: e.target.value })}
              >
                <option value="">All guilds</option>
                {unavailableGuild && (
                  <option value={guild}>Selected guild</option>
                )}
                {guilds.data?.map((item) => (
                  <option key={item.guild_code} value={item.guild_code}>
                    {guildLabel(item)}
                  </option>
                ))}
              </select>
            }
            secondaryInlineOnWide
            secondaryLabel="Filters"
            secondaryFilters={
              <>
                <select
                  aria-label="Guild role"
                  className={field + ' flex-[1_1_8rem]'}
                  value={role}
                  onChange={(e) => change({ role: e.target.value })}
                >
                  <option value="">All roles</option>
                  {GAME_ROLES.map((item) => (
                    <option key={item} value={item}>
                      {item.charAt(0).toUpperCase() + item.slice(1)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Account"
                  className={field + ' flex-[1_1_10rem]'}
                  value={account}
                  onChange={(e) => change({ account: e.target.value })}
                >
                  <option value="">All players</option>
                  <option value="true">With account</option>
                  <option value="false">Without account</option>
                </select>
              </>
            }
            activeSecondaryCount={active}
            activeCount={narrowed}
            onReset={reset}
          />
          {guilds.failed ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              Could not load guild options.
              <Button
                variant="outline"
                className="min-h-11 text-sm"
                onClick={guilds.refresh}
              >
                Retry guilds
              </Button>
            </div>
          ) : unavailableGuild && guilds.data ? (
            <p role="status" className="text-sm">
              That guild is no longer listed. Reset to search all guilds.
            </p>
          ) : null}
          {data?.matchedBy === 'email' && data.users.length > 0 && (
            <p className="text-sm text-secondary-wh40k">
              Email matches · No players matched by name, Discord or ID.
            </p>
          )}
        </div>
      </Panel>
      {notice && (
        <div
          ref={message}
          tabIndex={-1}
          className="flex items-center justify-between gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) px-3 py-1 text-sm"
        >
          {notice.warning ? (
            <TriangleAlert
              aria-hidden="true"
              className="size-5 shrink-0 text-primary-wh40k"
            />
          ) : (
            <CircleCheck
              aria-hidden="true"
              className="size-5 shrink-0 text-primary-wh40k"
            />
          )}
          <p
            role={notice.warning ? 'alert' : 'status'}
            className="flex-1 wrap-anywhere"
          >
            {notice.message}
          </p>
          <Button
            variant="ghost"
            className={iconButton}
            onClick={() => {
              setNotice(null)
              heading.current?.focus()
            }}
            aria-label="Dismiss result"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      )}
      {hint ? (
        <p role="status" className="py-2 text-sm">
          {hint}
        </p>
      ) : results.failed ? (
        <Panel>
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 text-sm"
          >
            Could not load users. Your filters are still here.
            <Button
              variant="outline"
              className="min-h-11 text-sm"
              onClick={results.refresh}
            >
              Try again
            </Button>
          </div>
        </Panel>
      ) : !data ? (
        <p role="status" className="py-3 text-sm text-secondary-wh40k">
          Searching users…
        </p>
      ) : data.users.length === 0 ? (
        <Panel>
          <div role="status" className="space-y-1 text-sm">
            <h3 className="font-semibold">
              {offset ? 'This page is now empty' : 'No matching users'}
            </h3>
            <p className="text-secondary-wh40k">
              {offset
                ? 'The result count changed. Go back to the first page.'
                : scoped
                  ? 'Clear guild and role filters and include accounts to search email addresses.'
                  : 'Try another name, guild code, Discord name, player ID or email address.'}
            </p>
            {offset > 0 && (
              <Button
                variant="outline"
                className="mt-2 min-h-11 text-sm"
                onClick={() => goTo(0)}
              >
                First page
              </Button>
            )}
          </div>
        </Panel>
      ) : (
        <>
          <DirectoryAccounts
            users={data.users}
            guilds={guilds.data ?? []}
            entireGuild={entireGuild}
            onBanUser={onBanUser}
            onResult={complete}
          />
          {data.total > limit && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <Button
                variant="outline"
                className="min-h-11 gap-1 text-sm"
                disabled={!offset}
                onClick={() => goTo(Math.max(0, offset - limit))}
              >
                <ChevronLeft aria-hidden="true" className="size-4" /> Previous
              </Button>
              <span className="tabular-nums text-secondary-wh40k">
                {Math.floor(offset / limit) + 1} /{' '}
                {Math.ceil(data.total / limit)}
              </span>
              <Button
                variant="outline"
                className="min-h-11 gap-1 text-sm"
                disabled={end >= data.total}
                onClick={() => goTo(end)}
              >
                Next <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
