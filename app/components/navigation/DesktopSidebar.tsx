'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { ChromeLink as Link } from './ChromeLink'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { cn } from '@/app/lib/utils/cn'
import { resolveActiveSection } from './section-active'
import {
  resolveActiveWorkspace,
  type Workspace,
  type WorkspaceId
} from './workspaces'

interface DesktopSidebarProps {
  /** Visibility-filtered workspaces, as returned by `resolveAccountNavigationState`. */
  workspaces: Workspace[]
  /** Season carried onto internal links; null leaves them unchanged. */
  currentSeason: string | null
  logoUrl?: string
  logoLabel?: string
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-(--text-primary)'

/**
 * Desktop navigation: a full-height rail listing each visible workspace with its
 * section links as labelled rows. It presents the list it is given and keeps no
 * route table or permission rule of its own. The group holding the current page
 * is open; the others fold away behind a toggle. Rendered from the `lg`
 * breakpoint up, where the phone bar and menu are not.
 */
export function DesktopSidebar({
  workspaces,
  currentSeason,
  logoUrl,
  logoLabel
}: DesktopSidebarProps) {
  const pathname = usePathname() ?? '/'
  const activeWorkspaceId = resolveActiveWorkspace(pathname).id
  const activeSection = resolveActiveSection(
    pathname,
    workspaces.find((workspace) => workspace.id === activeWorkspaceId)
      ?.sections ?? []
  )

  const [open, setOpen] = useState<ReadonlySet<WorkspaceId>>(
    () => new Set([activeWorkspaceId])
  )
  // Arriving in a workspace opens its group; later toggles are left alone.
  const [seenWorkspaceId, setSeenWorkspaceId] = useState(activeWorkspaceId)
  if (seenWorkspaceId !== activeWorkspaceId) {
    setSeenWorkspaceId(activeWorkspaceId)
    setOpen((previous) => new Set(previous).add(activeWorkspaceId))
  }

  const toggle = (id: WorkspaceId) =>
    setOpen((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <aside
      data-desktop-sidebar
      aria-label="Workspace navigation"
      className="fixed inset-y-0 left-0 z-40 hidden w-(--desktop-sidebar-width) flex-col border-r border-(--card-border) bg-(--dropdown-bg-solid) lg:flex"
    >
      <Link
        href="/home"
        aria-label="Tacticus Analytics home"
        className={cn(
          'flex h-12 shrink-0 items-center gap-2 border-b border-(--card-border) px-4',
          focusRing
        )}
      >
        {logoUrl ? (
          <img src={logoUrl} alt={logoLabel ?? ''} className="h-7 w-7" />
        ) : (
          <AnalyticsIcon
            className="h-7 w-7 shrink-0 text-(--primary)"
            aria-hidden="true"
          />
        )}
        <span className="truncate text-base font-bold tracking-[-0.02em] text-(--text-primary)">
          Tacticus Analytics
        </span>
      </Link>

      <nav
        aria-label="Workspaces"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2.5"
      >
        <ul className="flex flex-col gap-0.5">
          {workspaces.map((workspace) => {
            const WorkspaceIcon = workspace.icon
            const expanded = open.has(workspace.id)
            const listId = `desktop-nav-${workspace.id}`

            return (
              <li key={workspace.id}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={listId}
                  onClick={() => toggle(workspace.id)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm font-semibold transition-colors motion-reduce:transition-none hover:bg-(--workspace-current-bg)',
                    'text-(--text-primary)',
                    focusRing
                  )}
                >
                  <WorkspaceIcon
                    className={cn(
                      'size-7 shrink-0 rounded-lg p-1.5 ring-1',
                      activeWorkspaceId === workspace.id
                        ? 'bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] ring-[color-mix(in_srgb,var(--primary)_42%,var(--card-border))]'
                        : 'bg-(--surface-well) ring-(--card-border)'
                    )}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {workspace.label}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none',
                      !expanded && '-rotate-90'
                    )}
                    aria-hidden="true"
                  />
                </button>

                {expanded && (
                  <ul
                    id={listId}
                    className="relative mb-1 flex flex-col before:absolute before:inset-y-2 before:left-[1.375rem] before:w-px before:bg-(--card-border)"
                  >
                    {workspace.sections.map((section) => {
                      const active = section === activeSection
                      const rowClass = cn(
                        'relative flex min-h-11 items-center gap-2 rounded-lg py-2 pr-2 pl-12 text-sm transition-colors motion-reduce:transition-none hover:bg-(--workspace-current-bg)',
                        active
                          ? 'bg-(--workspace-current-bg) font-semibold shadow-[inset_0_0_0_1px_var(--card-border)]'
                          : 'font-normal',
                        'text-(--text-primary)',
                        focusRing
                      )
                      const marker = active && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-[1.3125rem] w-[3px] rounded-full bg-(--text-primary)"
                        />
                      )

                      return (
                        <li key={section.href}>
                          {section.external ? (
                            <a
                              href={section.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={rowClass}
                            >
                              <span className="min-w-0 flex-1 wrap-anywhere">
                                {section.label}
                              </span>
                              <span aria-hidden="true">↗</span>
                              <span className="sr-only">
                                (opens in new tab)
                              </span>
                            </a>
                          ) : (
                            <Link
                              href={getHrefWithSeason(
                                section.href,
                                currentSeason
                              )}
                              aria-current={active ? 'page' : undefined}
                              className={rowClass}
                            >
                              {marker}
                              <span className="min-w-0 flex-1 wrap-anywhere">
                                {section.label}
                              </span>
                            </Link>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}
