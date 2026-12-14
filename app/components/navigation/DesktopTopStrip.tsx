'use client'

import { usePathname } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import SeasonSelector from '@/app/components/SeasonSelector'
import { resolveActiveSection } from './section-active'
import { PageFinder } from './PageFinder'
import { StatusSlot } from '@/app/providers/CornerDockContext'
import { UserMenu } from './UserMenu'
import type { AccountNavigationPolicyInput } from './account-navigation'
import { resolveActiveWorkspace, type Workspace } from './workspaces'

interface DesktopTopStripProps extends AccountNavigationPolicyInput {
  user: { id: string; email?: string }
  /** Visibility-filtered workspaces; the page name is read from this list. */
  workspaces: Workspace[]
  currentSeason: string
  inactiveNavigation: boolean
  onLogout: () => void
}

/**
 * Slim desktop strip: where the user is, the season in force and the account
 * menu. Destinations live in the sidebar. Sticky, and the single
 * `data-app-chrome` element on desktop, so sticky page headers measure it.
 */
export function DesktopTopStrip({
  workspaces,
  currentSeason,
  inactiveNavigation,
  onLogout,
  ...account
}: DesktopTopStripProps) {
  const pathname = usePathname() ?? '/'
  const workspace = workspaces.find(
    (candidate) => candidate.id === resolveActiveWorkspace(pathname).id
  )
  const section = workspace
    ? resolveActiveSection(pathname, workspace.sections)
    : null

  return (
    <div
      data-app-chrome
      data-testid="desktop-top-strip"
      className="sticky top-0 z-50 hidden h-12 items-center justify-between gap-3 border-b border-(--card-border) bg-(--dropdown-bg-solid) px-4 lg:flex xl:px-6"
    >
      <p
        data-testid="desktop-page-identity"
        className="flex min-w-0 items-center gap-1.5"
      >
        {workspace && (
          <span className="shrink-0 font-mono text-micro font-semibold uppercase tracking-[0.09em] text-(--text-primary)">
            {workspace.label}
          </span>
        )}
        {workspace && section && (
          <ChevronRight
            className="h-3.5 w-3.5 shrink-0 text-(--text-primary)"
            aria-hidden="true"
          />
        )}
        {section && (
          <span className="truncate text-sm font-semibold tracking-[-0.01em] text-(--text-primary)">
            {section.label}
          </span>
        )}
      </p>
      <div className="flex shrink-0 items-center gap-2">
        {!inactiveNavigation && (
          <PageFinder
            workspaces={workspaces}
            currentSeason={currentSeason}
            pathname={pathname}
          />
        )}
        {!inactiveNavigation && (
          <SeasonSelector currentSeason={currentSeason} compact />
        )}
        <StatusSlot layout="desktop" />
        <UserMenu
          {...account}
          currentSeason={currentSeason}
          onLogout={onLogout}
        />
      </div>
    </div>
  )
}
