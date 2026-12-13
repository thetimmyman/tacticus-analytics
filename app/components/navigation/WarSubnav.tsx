'use client'

import { ChromeLink as Link } from './ChromeLink'
import { ChevronDown } from 'lucide-react'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  RadixDropdownMenu,
  RadixDropdownMenuTrigger,
  RadixDropdownMenuItem,
  RadixDropdownMenuContent
} from '@tacticus/ui-kit/radix-dropdown'
import { cn } from '@/app/lib/utils/cn'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import {
  warGlobalLinks,
  warDetailTabs,
  type NavItem,
  type WarSubnavMode
} from './config'

interface WarSubnavProps {
  mode: WarSubnavMode
  className?: string
}

export function WarSubnav({ mode, className }: WarSubnavProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentSeason = searchParams.get('season')

  const warId = mode.kind === 'detail' ? mode.warId : null

  const links: NavItem[] = warId
    ? warDetailTabs.map((tab) => ({
        href: `/wars/${warId}${tab.suffix}`,
        label: tab.label,
        icon: tab.icon
      }))
    : warGlobalLinks

  const isLinkActive = (item: NavItem) => {
    const matchPath = item.activePrefix ?? item.href
    if (warId) {
      const base = `/wars/${warId}`
      if (matchPath === base) return pathname === base
      return pathname.startsWith(matchPath)
    }
    // Global mode: /wars matches exactly only for War Reports.
    if (matchPath === '/wars') return pathname === '/wars'
    // /war-room/matchups has its own tab.
    if (matchPath === '/war-room') return pathname === '/war-room'
    return pathname.startsWith(matchPath)
  }

  const activeLink = links.find((item) => isLinkActive(item))
  const ActiveIcon = activeLink?.icon ?? links[0]?.icon

  const renderNavLink = (item: NavItem) => {
    const active = isLinkActive(item)
    const href = getHrefWithSeason(item.href, currentSeason)
    const Icon = item.icon

    return (
      <Link
        key={item.href}
        href={href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'inline-flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1.5 text-sm font-medium focus-visible:-outline-offset-2',
          active
            ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-(--accent) font-bold underline decoration-2 underline-offset-4'
            : 'text-secondary-wh40k hover:text-primary-wh40k hover:bg-(--hover-bg)'
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{item.label}</span>
      </Link>
    )
  }

  return (
    <div className={cn('min-w-0', className)}>
      {/* Desktop: horizontal chip rail */}
      <nav
        aria-label="Wars navigation"
        className="hidden md:block overflow-x-auto rounded-lg border border-(--card-border) bg-(--card-bg) p-0.5"
      >
        <div className="flex gap-0.5 min-w-max">{links.map(renderNavLink)}</div>
      </nav>

      {/* Mobile: compact dropdown */}
      <div className="md:hidden">
        <RadixDropdownMenu modal={false}>
          <RadixDropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                'no-transition inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold w-full',
                'border border-(--card-border) bg-(--card-bg) text-primary-wh40k hover:bg-(--hover-bg)'
              )}
            >
              {ActiveIcon && (
                <ActiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="flex-1 text-left">
                {activeLink?.label ?? links[0]?.label ?? 'Navigate'}
              </span>
              <span className="text-xs font-medium text-secondary-wh40k">
                Switch view
              </span>
              <ChevronDown className="size-4 ml-auto" aria-hidden="true" />
            </button>
          </RadixDropdownMenuTrigger>
          <RadixDropdownMenuContent
            align="start"
            className="max-h-(--radix-dropdown-menu-content-available-height) w-(--radix-dropdown-menu-trigger-width) max-w-[calc(100vw-1rem)] overflow-y-auto! overscroll-contain"
          >
            <div className="flex flex-col gap-1 p-1">
              {links.map((item) => {
                const active = isLinkActive(item)
                const href = getHrefWithSeason(item.href, currentSeason)
                const Icon = item.icon

                return (
                  <RadixDropdownMenuItem key={item.href} asChild>
                    <Link
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex min-h-11 items-center gap-2 rounded-md px-3 py-2 text-sm data-highlighted:bg-(--hover-bg)! data-highlighted:text-primary-wh40k! data-highlighted:ring-2 data-highlighted:ring-inset data-highlighted:ring-(--accent)',
                        active
                          ? 'bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] text-(--accent) font-medium'
                          : 'text-secondary-wh40k hover:text-primary-wh40k hover:bg-[color-mix(in_srgb,var(--primary)_5%,transparent)]'
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      {active && (
                        <span className="h-1.5 w-1.5 rounded-full bg-accent-wh40k" />
                      )}
                    </Link>
                  </RadixDropdownMenuItem>
                )
              })}
            </div>
          </RadixDropdownMenuContent>
        </RadixDropdownMenu>
      </div>
    </div>
  )
}
