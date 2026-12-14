'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Chip, Input, Panel } from '@tacticus/ui-kit'
import { RefreshCw, Search, UserMinus, UserPlus } from 'lucide-react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { InlineAlert } from '@/app/components/ui/InlineAlert'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { isRecord } from '@/app/lib/utils/coerce'
import {
  ROLE_TABS,
  type AdminUser,
  type RoleTab,
  type UserGrant
} from './user-manager-shared'
import { readAdminData, useAdminRead } from './useAdminRead'

type Account = UserGrant | AdminUser
interface Notice {
  message: string
  ok: boolean
}

function parseList(payload: unknown, admins: boolean): Account[] {
  const list = isRecord(payload) ? payload[admins ? 'admins' : 'testers'] : null
  if (
    !Array.isArray(list) ||
    !list.every(
      (row) =>
        isRecord(row) &&
        typeof row.user_id === 'string' &&
        typeof row.email === 'string' &&
        (admins
          ? typeof row.is_self === 'boolean'
          : typeof row.granted_at === 'string' &&
            (row.expires_at === null || typeof row.expires_at === 'string'))
    )
  )
    throw new Error('Invalid access list')
  return list
}
const readAdmins = (payload: unknown) => parseList(payload, true)
const readTesters = (payload: unknown) => parseList(payload, false)
const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric'
})
function date(value: string) {
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp)
    ? dateFormat.format(timestamp)
    : 'Unknown date'
}
function status(row: Account) {
  if (!('expires_at' in row) || row.expires_at === null) return 'active'
  const time = Date.parse(row.expires_at)
  if (!Number.isFinite(time)) return 'unknown'
  return time <= Date.now() ? 'expired' : 'active'
}
function canRemove(row: Account) {
  return row.email.includes('@') && !('is_self' in row && row.is_self)
}
function sameEntry(target: Account, current: Account) {
  if (
    !canRemove(current) ||
    current.user_id !== target.user_id ||
    current.email !== target.email ||
    current.display_name !== target.display_name
  )
    return false
  if ('is_self' in target) return 'is_self' in current
  return (
    'granted_at' in current &&
    current.granted_at === target.granted_at &&
    current.expires_at === target.expires_at &&
    current.notes === target.notes
  )
}

export function UserManagerRoleTab({
  activeTab,
  onFind
}: {
  activeTab: RoleTab
  onFind: () => void
}) {
  const view = ROLE_TABS.find((tab) => tab.key === activeTab)!
  const isAdmin = activeTab === 'admins'
  const parse = isAdmin ? readAdmins : readTesters
  const { data, failed, refresh, replace } = useAdminRead(view.endpoint, parse)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [target, setTarget] = useState<Account | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const feedback = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const term = query.trim().toLowerCase()
  const rows =
    data?.filter(
      (user) =>
        (!filter || status(user) === filter) &&
        (!term ||
          [user.display_name, user.email].some((value) =>
            value?.toLowerCase().includes(term)
          ))
    ) ?? []
  const current = data?.filter((row) => status(row) === 'active').length ?? 0
  const total = data?.length ?? 0

  async function remove() {
    if (!target || request.current || !canRemove(target)) return
    setBusy(true)
    const controller = new AbortController()
    request.current = controller
    const timer = window.setTimeout(() => controller.abort(), 30000)
    const read = () => readAdminData(view.endpoint, parse, controller.signal)
    try {
      const before = await read()
      if (!before.some((row) => sameEntry(target, row))) {
        replace(before)
        setNotice({
          ok: false,
          message:
            'The account or grant changed. Review the updated list. No removal was sent.'
        })
        return
      }
      controller.signal.throwIfAborted()
      const response = await fetch(view.endpoint + '/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ email: target.email })
      })
      if (!response.ok || (await response.json()).success !== true)
        throw new Error()
      const after = await read()
      replace(after)
      if (after.some((user) => user.user_id === target.user_id)) {
        setNotice({
          ok: false,
          message: 'Could not confirm removal. This account is still listed.'
        })
      } else {
        setNotice({
          ok: true,
          message:
            'Removed ' +
            view.name +
            ' ' +
            (status(target) === 'expired' ? 'entry' : 'access') +
            ' for ' +
            (target.display_name
              ? target.display_name + ' (' + target.email + ')'
              : target.email) +
            '.'
        })
      }
    } catch {
      setNotice({
        ok: false,
        message:
          'Could not confirm removal. Check the list before trying again.'
      })
      refresh()
    } finally {
      window.clearTimeout(timer)
      request.current = null
      setTarget(null)
      setBusy(false)
      requestAnimationFrame(() => {
        feedback.current?.focus()
        feedback.current?.scrollIntoView?.({ block: 'center' })
      })
    }
  }

  return (
    <div className="space-y-(--kit-gap)">
      <Panel flush>
        <div className="space-y-2 p-(--kit-pad)">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="min-w-0 flex-[1_1_16rem]">
              <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                <span className="text-(--accent)" aria-hidden="true">
                  {view.icon}
                </span>
                {view.label}
                {data && <Chip>{isAdmin ? total : current + ' active'}</Chip>}
              </h2>
              <p className="mt-1 text-sm text-secondary-wh40k">
                {view.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Button
                variant="outline"
                className="min-h-11 gap-2 text-sm"
                onClick={onFind}
              >
                <UserPlus aria-hidden="true" className="size-4" />
                Find users
              </Button>
              <Button
                variant="ghost"
                aria-label="Refresh list"
                className="size-11 min-h-11 px-0!"
                onClick={() => {
                  setNotice(null)
                  refresh()
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          {(total > 0 || query || filter) && (
            <FilterBar
              inlineSearch
              search={
                <div className="relative min-w-0 flex-[2_1_14rem]">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label="Filter accounts"
                    ref={input}
                    className="min-h-11 pl-9! text-base placeholder:opacity-100! sm:text-sm"
                    type="search"
                    placeholder="Name or email"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              }
              primaryFilters={
                !isAdmin && (
                  <select
                    aria-label="Grant status"
                    className="min-h-11 min-w-0 flex-[1_1_9rem] rounded-lg border border-(--card-border) bg-(--input-bg) pl-2 text-base sm:max-w-56 sm:text-sm"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="">All grants</option>
                    <option value="active">Active</option>
                    <option value="expired">Expired</option>
                  </select>
                )
              }
              onReset={() => {
                setQuery('')
                setFilter('')
                input.current?.focus()
              }}
              activeCount={Number(Boolean(query)) + Number(Boolean(filter))}
              resultCount={
                data && (filter || query)
                  ? rows.length + ' of ' + total + ' accounts'
                  : undefined
              }
            />
          )}
        </div>
      </Panel>

      {notice && (
        <div ref={feedback} tabIndex={-1} className="rounded-lg">
          <InlineAlert
            className="wrap-anywhere text-sm"
            role={notice.ok ? 'status' : 'alert'}
            tone={notice.ok ? 'success' : 'warning'}
            title={notice.message}
          />
        </div>
      )}

      {failed ? (
        <InlineAlert
          role="alert"
          tone="warning"
          title={'Could not load ' + view.label.toLowerCase() + '.'}
        >
          <Button
            className="mt-2 min-h-11 text-sm"
            variant="outline"
            onClick={refresh}
          >
            Try again
          </Button>
        </InlineAlert>
      ) : !data ? (
        <p role="status" className="py-3 text-sm text-secondary-wh40k">
          Loading accounts…
        </p>
      ) : !rows.length ? (
        <Panel>
          <div role="status" className="space-y-1">
            <h3 className="text-base font-semibold">
              {total
                ? 'No matching accounts'
                : 'No ' + view.label.toLowerCase()}
            </h3>
            <p className="text-sm text-secondary-wh40k">
              {total
                ? 'Try another name or reset your filters.'
                : 'Use Find users to select accounts and review their access.'}
            </p>
          </div>
        </Panel>
      ) : (
        <Panel flush>
          <ul
            aria-label={view.label}
            className="divide-y divide-(--card-border)"
          >
            {rows.map((row) => {
              const name =
                row.display_name ||
                (row.email.includes('@') ? row.email : 'Unnamed account')
              const own = 'is_self' in row && row.is_self
              const expired = status(row) === 'expired'
              return (
                <li
                  key={row.user_id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 p-(--kit-pad) text-sm hover:bg-(--hover-bg) lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]"
                >
                  <div className="min-w-0 wrap-anywhere max-sm:col-span-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="font-semibold">{name}</strong>
                      {own && <Chip tone="accent">You</Chip>}
                      {expired && <Chip tone="warn">Expired</Chip>}
                    </div>
                    {name !== row.email && (
                      <p className="text-secondary-wh40k">
                        {row.email.includes('@')
                          ? row.email
                          : 'Email unavailable'}
                      </p>
                    )}
                  </div>
                  <div className="col-start-1 min-w-0 wrap-anywhere text-xs text-secondary-wh40k lg:col-start-auto">
                    {row.guild_code && (
                      <p>
                        <span className="font-medium text-primary-wh40k">
                          {formatGuildDisplayLabel(null, row.guild_code)}
                        </span>
                        {row.role && (
                          <span className="capitalize"> · {row.role}</span>
                        )}
                      </p>
                    )}
                    {!isAdmin && 'granted_at' in row && (
                      <>
                        <p>
                          Granted {date(row.granted_at)}
                          {row.expires_at &&
                            (expired ? ' · Expired ' : ' · Expires ')}
                          {row.expires_at && date(row.expires_at)}
                        </p>
                        {row.notes && (
                          <p className="mt-1 whitespace-pre-wrap text-sm text-primary-wh40k">
                            {row.notes}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <div className="justify-self-end sm:col-start-2 sm:row-span-2 sm:row-start-1 lg:col-start-auto lg:row-auto">
                    {canRemove(row) && (
                      <Button
                        variant="outline"
                        className="min-h-11 gap-1.5 px-2! text-sm"
                        aria-label={
                          'Remove ' +
                          view.name +
                          ' ' +
                          (expired ? 'entry' : 'access') +
                          ' for ' +
                          name +
                          ' (' +
                          row.email +
                          ')'
                        }
                        onClick={() => setTarget(row)}
                      >
                        <UserMinus className="size-4" aria-hidden="true" />
                        Remove
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}
      {target && (
        <ConfirmDialog
          open
          title={
            status(target) === 'expired'
              ? 'Remove expired entry?'
              : 'Remove ' + view.name + ' access?'
          }
          tone="danger"
          busy={busy}
          busyLabel="Checking access…"
          onCancel={() => setTarget(null)}
          onConfirm={() => void remove()}
          confirmLabel={
            status(target) === 'expired' ? 'Remove entry' : 'Remove access'
          }
          description={
            <div className="space-y-2">
              <div>
                <strong className="block text-primary-wh40k">
                  {target.display_name || 'Account'}
                </strong>
                {target.email}
              </div>
              <p>
                {status(target) === 'expired'
                  ? 'This ' +
                    view.name +
                    ' grant already expired. This removes its record and notes.'
                  : isAdmin
                    ? 'This account will lose app administration across all guilds. Its guild role stays the same.'
                    : 'This removes the ' +
                      view.name +
                      ' tester grant and its notes. Other access stays the same.'}
              </p>
            </div>
          }
        />
      )}
    </div>
  )
}
