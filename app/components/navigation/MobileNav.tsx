'use client'

import { ChromeLink as Link } from './ChromeLink'
import { useNavigationOverlay } from './useNavigationOverlay'
import { usePathname } from 'next/navigation'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'
import { MemberName } from '@/app/components/ui/MemberName'
import { Avatar } from '@tacticus/ui-kit'
import SeasonSelector from '@/app/components/SeasonSelector'
import {
  RadixDropdownMenu,
  RadixDropdownMenuTrigger,
  RadixDropdownMenuContent,
  RadixDropdownMenuItem,
  RadixDropdownMenuSeparator
} from '@tacticus/ui-kit/radix-dropdown'
import { Menu } from 'lucide-react'
import {
  resolveAccountNavigationState,
  type AccountNavigationPolicyInput,
  type AccountNavigationUser
} from './account-navigation'
import { WorkspaceSectionMenuLink } from './WorkspaceSectionMenuLink'
import { StatusSlot } from '@/app/providers/CornerDockContext'
import { PageFinder } from './PageFinder'
import { MobileTabBar } from './MobileTabBar'
import { AccountIdentity, AccountMenuLogout } from './AccountMenuChrome'

interface MobileNavProps extends AccountNavigationPolicyInput {
  user: AccountNavigationUser
  currentSeason: string
  onLogout: () => void
}

export function MobileNav({
  user,
  profile,
  effectiveRole,
  guildThemeData,
  currentSeason,
  hasCluster = false,
  hideAnalytics = false,
  hasProfile = true,
  onLogout,
  userAccessLevels,
  featureReleaseStages = {}
}: MobileNavProps) {
  const pathname = usePathname()
  const overlay = useNavigationOverlay()
  const {
    guildDisplayLabel,
    inactiveNavigation,
    visibleWorkspaces: filteredWorkspaces
  } = resolveAccountNavigationState({
    effectiveRole,
    featureReleaseStages,
    guildThemeData,
    hasCluster,
    hasProfile,
    hideAnalytics,
    profile,
    userAccessLevels
  })

  // Reads workspaces.ts like the desktop nav, so every workspace page has a mobile entry.
  // The bottom bar reads the same filtered list; see MobileTabBar for the slot rule.
  return (
    <>
      <nav
        aria-label="Account and navigation"
        className="safe-top safe-x lg:hidden bg-(--dropdown-bg-solid) border-b border-(--card-border) sticky top-0 z-50"
        data-app-chrome
      >
        <div className="flex h-12 items-center justify-between gap-2 px-3">
          <Link
            href="/home"
            aria-label="Tacticus Analytics"
            className="flex min-h-11 min-w-11 shrink-0 items-center rounded-lg focus-visible:outline-2"
          >
            {guildThemeData?.logo_url ? (
              <img
                src={guildThemeData.logo_url}
                alt={guildThemeData.display_name}
                className="h-7 w-7 shrink-0"
              />
            ) : (
              <AnalyticsIcon className="h-7 w-7 shrink-0 text-(--primary)" />
            )}
            <span className="ml-1.5 hidden min-[390px]:inline text-sm font-bold tracking-tight text-primary-wh40k">
              <span className="sr-only sm:not-sr-only">Tacticus </span>Analytics
            </span>
          </Link>

          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            {!inactiveNavigation && (
              <PageFinder
                compact
                workspaces={filteredWorkspaces}
                currentSeason={currentSeason}
                pathname={pathname}
              />
            )}
            {!inactiveNavigation && (
              <div
                data-testid="mobile-season-control"
                className="shrink-0 [&_select]:min-h-11 [&_select:focus-visible]:outline-2 [&_select:focus-visible]:outline-(--primary)"
              >
                <SeasonSelector currentSeason={currentSeason} compact />
              </div>
            )}

            <StatusSlot layout="mobile" />
            <RadixDropdownMenu
              modal={false}
              open={overlay.open}
              onOpenChange={overlay.setOpen}
            >
              <RadixDropdownMenuTrigger asChild>
                <button
                  ref={overlay.menuTrigger}
                  type="button"
                  className="flex min-h-[44px] min-w-[44px] max-w-56 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-1 transition-colors hover:bg-(--workspace-current-bg)"
                >
                  <span className="sr-only">
                    Open account and navigation menu
                  </span>
                  <div className="hidden min-w-0 max-w-40 text-right sm:block">
                    <div
                      data-testid="mobile-account-player-label"
                      className="min-w-0 truncate text-[11px] leading-tight text-primary-wh40k"
                    >
                      <MemberName
                        value={profile?.display_name}
                        fallback="User"
                      />
                    </div>
                    <div
                      data-testid="mobile-account-guild-label"
                      className="min-w-0 truncate text-[11px] font-semibold leading-tight text-primary-wh40k"
                    >
                      {guildDisplayLabel === 'No Guild'
                        ? 'NO GUILD'
                        : guildDisplayLabel}
                    </div>
                  </div>
                  <div className="relative h-7 w-7 shrink-0">
                    <Avatar
                      displayName={
                        profile?.display_name || user.email || 'User'
                      }
                      guildCode={profile?.guild_code || 'DEFAULT'}
                      size="sm"
                      avatarUrl={profile?.avatar_url}
                    />
                  </div>
                  <Menu
                    className="hidden h-4 w-4 shrink-0 text-secondary-wh40k min-[358px]:block"
                    aria-hidden="true"
                  />
                </button>
              </RadixDropdownMenuTrigger>

              <RadixDropdownMenuContent
                onClickCapture={overlay.onClickCapture}
                onCloseAutoFocus={overlay.onCloseAutoFocus}
                onEscapeKeyDown={overlay.onEscapeKeyDown}
                align="end"
                sideOffset={4}
                className="w-[min(23rem,calc(100vw-1rem))] max-h-[min(85dvh,calc(100dvh_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom)_-_3.5rem_-_var(--mobile-navigation-height)))] overflow-y-auto bg-(--dropdown-bg-solid) border border-(--card-border)"
              >
                <AccountIdentity
                  currentSeason={currentSeason}
                  workspaces={filteredWorkspaces}
                  effectiveRole={effectiveRole}
                  guildDisplayLabel={guildDisplayLabel}
                  inactiveNavigation={inactiveNavigation}
                  profile={profile}
                  user={user}
                  variant="mobile"
                />

                <div className="p-2 space-y-2">
                  {filteredWorkspaces.map((workspace) => {
                    const WorkspaceIcon = workspace.icon

                    return (
                      <div key={workspace.id}>
                        <p className="text-[11px] font-bold text-secondary-wh40k mb-1 px-2 uppercase tracking-wide mt-2">
                          <WorkspaceIcon
                            className="mr-1 inline h-3 w-3 align-[-2px]"
                            aria-hidden="true"
                          />
                          {workspace.label}
                        </p>
                        <div className="grid grid-cols-2 gap-1">
                          {workspace.sections
                            .filter((section) => section.href !== '/profile')
                            .map((section) => {
                              return (
                                <RadixDropdownMenuItem
                                  key={section.href}
                                  asChild
                                >
                                  <WorkspaceSectionMenuLink
                                    currentSeason={currentSeason}
                                    pathname={pathname}
                                    section={section}
                                    variant="mobile"
                                  />
                                </RadixDropdownMenuItem>
                              )
                            })}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <RadixDropdownMenuSeparator className="bg-(--card-border)" />
                <AccountMenuLogout onLogout={onLogout} variant="mobile" />
              </RadixDropdownMenuContent>
            </RadixDropdownMenu>
          </div>
        </div>
      </nav>
      <MobileTabBar
        currentSeason={currentSeason}
        workspaces={filteredWorkspaces}
      />
    </>
  )
}
