'use client'

import { Suspense, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import type { UserRole, PlayerMapping } from '@tacticus/app-core/types'
import type {
  UserAccessLevels,
  FeatureReleaseStages
} from '@/app/lib/services/feature-release-service'
import { DesktopSidebar } from './DesktopSidebar'
import { DesktopTopStrip } from './DesktopTopStrip'
import {
  resolveAccountNavigationState,
  type AccountNavigationProfile,
  type GuildThemeData
} from './account-navigation'

interface DesktopChromeProps {
  effectiveRole: UserRole
  hideAnalytics?: boolean
  hasProfile?: boolean
  userAccessLevels?: UserAccessLevels | null
  featureReleaseStages?: FeatureReleaseStages
  user?: { id: string; email?: string } | null
  profile?: AccountNavigationProfile | PlayerMapping | null
  guildThemeData?: GuildThemeData | null
  hasCluster?: boolean
  initialLatestSeason?: string
}

function DesktopChromeContent(props: DesktopChromeProps) {
  const searchParams = useSearchParams()
  const currentSeason =
    searchParams.get('season') || props.initialLatestSeason || '81'

  const handleLogout = useCallback(async () => {
    await fetch('/api/auth/signout', {
      method: 'POST',
      redirect: 'manual'
    })
    window.location.replace('/')
  }, [])

  // Anonymous visitors take the public bar instead; there is nothing to list.
  if (!props.user) return null

  const profile = props.profile ?? null
  // The same filtered list the phone menu and tab bar read.
  const { inactiveNavigation, visibleWorkspaces } =
    resolveAccountNavigationState({
      effectiveRole: props.effectiveRole,
      featureReleaseStages: props.featureReleaseStages,
      guildThemeData: props.guildThemeData,
      hasCluster: props.hasCluster,
      hasProfile: props.hasProfile,
      hideAnalytics: props.hideAnalytics,
      profile,
      userAccessLevels: props.userAccessLevels
    })

  return (
    <>
      <DesktopSidebar
        workspaces={visibleWorkspaces}
        currentSeason={searchParams.get('season')}
        logoUrl={props.guildThemeData?.logo_url}
        logoLabel={props.guildThemeData?.display_name}
      />
      <DesktopTopStrip
        user={props.user}
        profile={profile}
        effectiveRole={props.effectiveRole}
        guildThemeData={props.guildThemeData}
        hasCluster={props.hasCluster}
        hideAnalytics={props.hideAnalytics}
        hasProfile={props.hasProfile}
        userAccessLevels={props.userAccessLevels}
        featureReleaseStages={props.featureReleaseStages}
        workspaces={visibleWorkspaces}
        currentSeason={currentSeason}
        inactiveNavigation={inactiveNavigation}
        onLogout={handleLogout}
      />
    </>
  )
}

/**
 * Desktop chrome for a signed-in session: the sidebar and the top strip. Both
 * are hidden below `lg`, where `MobileNav` carries the phone shell.
 */
export function DesktopChrome(props: DesktopChromeProps) {
  return (
    <Suspense
      fallback={
        <>
          {/* Holds the sidebar column so the page does not shift when it resolves. */}
          <aside
            data-desktop-sidebar
            aria-hidden="true"
            className="fixed inset-y-0 left-0 z-40 hidden w-(--desktop-sidebar-width) border-r border-(--card-border) bg-(--dropdown-bg-solid) lg:block"
          />
          <div
            aria-hidden="true"
            className="hidden h-12 border-b border-(--card-border) lg:block"
          />
        </>
      }
    >
      <DesktopChromeContent {...props} />
    </Suspense>
  )
}
