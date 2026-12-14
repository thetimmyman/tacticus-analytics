'use client'

import { useState } from 'react'
import { KeyRound, ShieldOff, Users, X } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { isRecord } from '@/app/lib/utils/coerce'
import {
  ROLE_TABS,
  type AdminUser,
  type RoleType,
  type UserGrant,
  type UserResult,
  type ViewTab
} from './user-manager-shared'
import { UserManagerSearchTab } from './UserManagerSearchTab'
import { UserManagerRoleTab } from './UserManagerRoleTab'
import { InviteCodeManager } from './InviteCodeManager'
import { BanUserDialog, BannedUsersTab } from './UserBanManager'
import { initialFilters, useAdminRead } from './useAdminDirectory'

const views = [
  { key: 'search', label: 'Directory', short: 'Directory', icon: <Users /> },
  ...ROLE_TABS.map((tab) => ({
    ...tab,
    short:
      tab.key === 'admins' ? 'Admins' : tab.key === 'alpha' ? 'Alpha' : 'Beta'
  })),
  { key: 'bans', label: 'Banned Users', short: 'Banned', icon: <ShieldOff /> },
  { key: 'invites', label: 'Invite Codes', short: 'Invite', icon: <KeyRound /> }
] as const

type RoleView = 'admins' | 'alpha' | 'beta'
const endpoints = {
  admin: '/api/admin/app-admins',
  alpha_tester: '/api/admin/alpha-testers',
  beta_tester: '/api/admin/beta-testers'
}
function readRoles(payload: unknown): (UserGrant | AdminUser)[] {
  if (!isRecord(payload)) throw new Error('Missing role list')
  const rows = payload.admins ?? payload.testers
  if (!Array.isArray(rows)) throw new Error('Invalid role list')
  return rows
}

function RoleList({ activeTab }: { activeTab: RoleView }) {
  const [filterQuery, setFilterQuery] = useState('')
  const [error, setError] = useState(false)
  const [success, setSuccess] = useState(false)
  const type = ROLE_TABS.find((tab) => tab.key === activeTab)!.roleType
  const { data, failed, refresh } = useAdminRead(endpoints[type], readRoles)
  async function removeFromRole(email: string, roleType: RoleType) {
    if (!confirm('Remove access for ' + email + '?')) return
    setError(false)
    setSuccess(false)
    try {
      const res = await fetch(endpoints[roleType] + '/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      })
      if (!res.ok) throw new Error()
      setSuccess(true)
    } catch {
      setError(true)
    } finally {
      refresh()
    }
  }
  function filterList<
    T extends { email: string; display_name?: string | null }
  >(users: T[]) {
    const q = filterQuery.trim().toLowerCase()
    return users.filter((user) =>
      [user.email, user.display_name].some((value) =>
        value?.toLowerCase().includes(q)
      )
    )
  }
  return (
    <>
      {error && (
        <p role="alert">
          Could not confirm this change. Check the list before retrying.
        </p>
      )}
      {success && <p role="status">Access removed.</p>}
      <Button variant="outline" className="min-h-11" onClick={refresh}>
        Refresh
      </Button>
      {failed ? (
        <p role="alert">Could not load this list. Refresh to try again.</p>
      ) : data ? (
        <UserManagerRoleTab
          activeTab={activeTab}
          filterQuery={filterQuery}
          setFilterQuery={setFilterQuery}
          admins={activeTab === 'admins' ? (data as AdminUser[]) : []}
          alphaTesters={activeTab === 'alpha' ? (data as UserGrant[]) : []}
          betaTesters={activeTab === 'beta' ? (data as UserGrant[]) : []}
          filterList={filterList}
          removeFromRole={removeFromRole}
        />
      ) : (
        <p role="status">Loading accounts…</p>
      )}
    </>
  )
}

export function UserManager() {
  const [activeTab, setActiveTab] = useState<ViewTab>('search')
  const [filters, setFilters] = useState(initialFilters)
  const [banTarget, setBanTarget] = useState<UserResult | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [banRefreshToken, setBanRefreshToken] = useState(0)
  function choose(tab: ViewTab) {
    if (tab === activeTab) return
    setSuccess(null)
    setActiveTab(tab)
  }
  return (
    <div className="space-y-(--kit-gap)">
      <label className="flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) pl-3 sm:hidden">
        <span className="shrink-0 text-sm text-secondary-wh40k">Manage</span>
        <select
          className="min-h-11 min-w-0 flex-1 rounded-lg border-0 bg-transparent pl-2 text-base font-semibold text-primary-wh40k"
          aria-label="Manage users"
          value={activeTab}
          onChange={(e) => choose(e.target.value as ViewTab)}
        >
          {views.map(({ key, label }) => (
            <option key={key} value={key}>
              {key === 'search' ? 'User directory' : label}
            </option>
          ))}
        </select>
      </label>
      <div
        role="group"
        aria-label="User management"
        className="hidden grid-cols-6 gap-1 rounded-xl border border-(--card-border) bg-(--card-bg) p-1 sm:grid"
      >
        {views.map(({ key, label, short, icon }) => (
          <button
            type="button"
            key={key}
            aria-label={label}
            aria-pressed={activeTab === key}
            onClick={() => choose(key)}
            className="flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg px-1 py-1 text-sm font-medium text-secondary-wh40k hover:bg-(--hover-bg) aria-pressed:bg-(--accent) aria-pressed:font-semibold aria-pressed:text-(--on-accent)"
          >
            <span
              aria-hidden="true"
              className="hidden shrink-0 lg:block [&>svg]:size-4"
            >
              {icon}
            </span>
            <span className="xl:hidden">{short}</span>
            <span className="hidden xl:block">{label}</span>
          </button>
        ))}
      </div>
      {success && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-(--card-border) px-3 text-sm">
          <p role="status" className="wrap-anywhere">
            {success}
          </p>
          <button
            type="button"
            aria-label="Dismiss message"
            className="grid size-11 shrink-0 place-items-center"
            onClick={() => setSuccess(null)}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {activeTab === 'search' ? (
        <UserManagerSearchTab
          filters={filters}
          setFilters={setFilters}
          onBanUser={setBanTarget}
        />
      ) : activeTab === 'bans' ? (
        <BannedUsersTab refreshToken={banRefreshToken} onLifted={setSuccess} />
      ) : activeTab === 'invites' ? (
        <InviteCodeManager />
      ) : (
        <RoleList key={activeTab} activeTab={activeTab} />
      )}
      {banTarget && (
        <BanUserDialog
          target={banTarget}
          onClose={() => setBanTarget(null)}
          onBanned={(message) => {
            setBanTarget(null)
            setBanRefreshToken((n) => n + 1)
            setActiveTab('bans')
            setSuccess(message)
          }}
        />
      )}
    </div>
  )
}
