'use client'

import { LogOut } from 'lucide-react'
import { ChromeLink as Link } from './ChromeLink'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'

interface OnboardingNavProps {
  onLogout: () => void
}

export function OnboardingNav({ onLogout }: OnboardingNavProps) {
  return (
    <nav
      aria-label="Setup navigation"
      data-public-navigation
      className="scheme-dark sticky top-0 z-50 border-b border-white/10 bg-black text-white"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-1 px-3 text-[13px] font-semibold min-[360px]:text-sm sm:gap-3 sm:px-6 lg:px-8">
        <Link
          href="/onboarding"
          aria-label="Tacticus Analytics"
          className="mr-auto flex min-h-11 min-w-11 shrink-0 items-center gap-2 rounded-lg text-white"
        >
          <AnalyticsIcon />
          <span className="hidden text-lg font-bold tracking-tight sm:inline">
            Tacticus Analytics
          </span>
        </Link>
        <Link
          href="/explore"
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-gray-200 hover:bg-white/10 hover:text-white sm:px-3"
        >
          Explore
        </Link>
        <Link
          href="/onboarding/dashboard"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-2.5 font-bold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none sm:px-4"
        >
          Guild setup
        </Link>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-gray-200 hover:bg-white/10 hover:text-white sm:px-3"
        >
          <LogOut aria-hidden="true" className="hidden size-4 sm:block" />
          Sign out
        </button>
      </div>
    </nav>
  )
}
