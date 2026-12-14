'use client'

import { ArrowUp, ArrowUpRight } from 'lucide-react'
import { CopyableId } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import {
  helpLinks,
  communityLinks,
  policyLinks
} from '@/app/components/navigation/public-resources'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'
import VersionFooter from '@/app/components/VersionFooter'

interface FooterProps {
  variant?: 'default' | 'minimal'
}

const groups = [
  { label: 'Help', links: helpLinks },
  { label: 'Community', links: communityLinks },
  { label: 'Policies', links: policyLinks }
]
const support = [
  { label: 'Buy me a Coffee', href: 'https://buymeacoffee.com/TimmyMan' },
  {
    label: 'Patreon',
    href: 'https://www.patreon.com/c/thetimmyman?utm_medium=unknown&utm_source=join_link&utm_campaign=creatorshare_creator&utm_content=copyLink'
  }
]
const linkClass =
  'inline-flex min-h-11 min-w-11 items-center gap-1 rounded-md py-1.5 text-sm font-medium text-secondary-wh40k hover:text-primary-wh40k hover:underline underline-offset-4'

export default function Footer({ variant = 'default' }: FooterProps) {
  if (variant === 'minimal')
    return (
      <footer className="space-y-1 border-t border-(--card-border) px-3 py-4 text-center text-xs text-secondary-wh40k">
        <p>© 2025 Tacticus Analytics</p>
        <VersionFooter />
      </footer>
    )
  return (
    <footer className="border-t border-(--card-border) bg-(--card-bg) text-primary-wh40k">
      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 lg:px-8">
        <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(16rem,.9fr)_2fr] lg:gap-6">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <AnalyticsIcon className="size-8 shrink-0" />
              <span className="text-base font-bold tracking-tight">
                Tacticus Analytics
              </span>
            </div>
            <p className="text-sm text-secondary-wh40k">
              Created by TimmyMan for the Tacticus community
            </p>
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="text-secondary-wh40k">Referral code</span>
              <CopyableId
                label="referral code"
                value="TEN-05-BID"
                className="rounded-md bg-(--hover-bg) pl-2 [&_code]:select-all [&_button]:min-h-11 [&_button]:min-w-11"
              />
            </div>
            <div className="flex flex-wrap gap-x-4">
              {support.map(({ label, href }) => (
                <a
                  className={linkClass}
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {label}
                  <ArrowUpRight
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ))}
            </div>
          </div>
          <nav
            aria-label="Footer"
            className="grid min-w-0 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-x-3 gap-y-2 sm:grid-cols-[.8fr_1fr_1.2fr]"
          >
            {groups.map(({ label, links }) => (
              <div key={label} className="min-w-0 last:max-sm:col-span-full">
                <h2 className="text-sm font-bold">{label}</h2>
                <ul
                  className={
                    links === policyLinks
                      ? 'flex flex-wrap gap-x-4 sm:flex-col'
                      : 'flex flex-col'
                  }
                >
                  {links.map((link) => (
                    <li key={link.href} className="min-w-0">
                      <Link
                        href={link.href}
                        className={linkClass + ' wrap-anywhere'}
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-3 space-y-1.5 border-t border-(--card-border) pt-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <VersionFooter />
            <a href="#main-content" className={linkClass}>
              <ArrowUp className="size-4" aria-hidden="true" />
              Back to top
            </a>
          </div>
          <p className="text-xs leading-relaxed text-secondary-wh40k">
            © 2025 Tacticus Analytics. All rights reserved.
          </p>
          <p className="text-xs leading-relaxed text-secondary-wh40k">
            Warhammer 40,000: Tacticus © Copyright Games Workshop Limited 2025.
            Tacticus, the Tacticus logo, GW, Games Workshop, Space Marine, 40K,
            Warhammer, Warhammer 40,000, 40,000, the &apos;Aquila&apos;
            Double-headed Eagle logo, and all associated logos, illustrations,
            images, names, creatures, races, vehicles, locations, weapons,
            characters, and the distinctive likeness thereof, are either ® or
            TM, and/or © Games Workshop Limited, variably registered around the
            world, and used under licence. All rights reserved to their
            respective owners.
          </p>
          <p className="text-xs leading-relaxed text-secondary-wh40k">
            &apos;Snowprint&apos;, &apos;Snowprint Studios&apos; and the
            Snowprint logo © Copyright Snowprint Studios AB 2025.
          </p>
        </div>
      </div>
    </footer>
  )
}
