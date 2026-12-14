'use client'

import { useRef, useState } from 'react'
import {
  CircleCheck,
  KeyRound,
  ShieldOff,
  TriangleAlert,
  Users,
  X
} from 'lucide-react'
import { ROLE_TABS, type UserResult, type ViewTab } from './user-manager-shared'
import { UserManagerSearchTab } from './UserManagerSearchTab'
import { UserManagerRoleTab } from './UserManagerRoleTab'
import { InviteCodeManager } from './InviteCodeManager'
import { BanUserDialog, BannedUsersTab } from './UserBanManager'
import { initialFilters } from './useAdminDirectory'

const views = [
  { key: 'search', label: 'Directory', short: 'Directory', icon: <Users /> },
  ...ROLE_TABS,
  { key: 'bans', label: 'Banned Users', short: 'Banned', icon: <ShieldOff /> },
  { key: 'invites', label: 'Invite Codes', short: 'Invite', icon: <KeyRound /> }
] as const

export function UserManager() {
  const [activeTab, setActiveTab] = useState<ViewTab>('search')
  const search = useRef<HTMLInputElement>(null)
  const [filters, setFilters] = useState(initialFilters)
  const [banTarget, setBanTarget] = useState<UserResult | null>(null)
  const [notice, setNotice] = useState<{
    message: string
    warning: boolean
  } | null>(null)
  const feedback = useRef<HTMLDivElement>(null)
  function show(message: string, warning = false) {
    setNotice({ message, warning })
    requestAnimationFrame(() => {
      feedback.current?.focus()
      feedback.current?.scrollIntoView?.({ block: 'center' })
    })
  }
  function showBans(message: string, warning = false) {
    setBanTarget(null)
    setBanRefreshToken((n) => n + 1)
    setActiveTab('bans')
    show(message, warning)
  }
  const [banRefreshToken, setBanRefreshToken] = useState(0)
  function choose(tab: ViewTab) {
    if (tab === activeTab) return
    setNotice(null)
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
        className="hidden grid-cols-6 gap-1 rounded-xl border border-(--card-border) bg-(--surface-well) p-1 sm:grid"
      >
        {views.map(({ key, label, short, icon }) => (
          <button
            type="button"
            key={key}
            aria-label={label}
            aria-pressed={activeTab === key}
            onClick={() => choose(key)}
            className="flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border border-transparent px-1 py-1 text-sm font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:border-[color-mix(in_srgb,var(--accent)_40%,var(--card-border))] aria-pressed:bg-(--card-bg) aria-pressed:font-bold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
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
      {notice && (
        <div
          ref={feedback}
          tabIndex={-1}
          className="flex items-center justify-between gap-2 rounded-lg border border-(--card-border) px-3 text-sm"
        >
          {notice.warning ? (
            <TriangleAlert aria-hidden="true" className="size-5 shrink-0" />
          ) : (
            <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
          )}
          <p
            role={notice.warning ? 'alert' : 'status'}
            className="flex-1 wrap-anywhere"
          >
            {notice.message}
          </p>
          <button
            type="button"
            aria-label="Dismiss message"
            className="grid size-11 shrink-0 place-items-center"
            onClick={() => setNotice(null)}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {activeTab === 'search' ? (
        <UserManagerSearchTab
          query={search}
          filters={filters}
          setFilters={setFilters}
          onBanUser={setBanTarget}
        />
      ) : activeTab === 'bans' ? (
        <BannedUsersTab refreshToken={banRefreshToken} onLifted={show} />
      ) : activeTab === 'invites' ? (
        <InviteCodeManager />
      ) : (
        <UserManagerRoleTab
          key={activeTab}
          activeTab={activeTab}
          onFind={() => {
            choose('search')
            requestAnimationFrame(() => search.current?.focus())
          }}
        />
      )}
      {banTarget && (
        <BanUserDialog
          target={banTarget}
          onClose={() => setBanTarget(null)}
          onBanned={showBans}
          onInspect={() =>
            showBans(
              'Check active bans before trying again. The last change was not confirmed.',
              true
            )
          }
        />
      )}
    </div>
  )
}
