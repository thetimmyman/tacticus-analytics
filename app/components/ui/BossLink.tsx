'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'

interface BossLinkProps {
  bossName: string
  season?: string
  guild?: string
  level?: string
  prime?: boolean
  className?: string
  children?: React.ReactNode
  showPortrait?: boolean
  portraitSize?: 'small' | 'medium' | 'large'
  portraitVariant?: 'portrait' | 'icon' | 'thumbnail'
}

export function BossLink({
  bossName,
  season,
  guild,
  level,
  prime = false,
  className = '',
  children,
  showPortrait = false,
  portraitSize = 'small',
  portraitVariant = 'icon'
}: BossLinkProps) {
  const pathname = usePathname()

  // Curated name for label and tooltip; raw `bossName` still keys the portrait and /boss href.
  const displayName = getBossDisplayName(bossName)

  const content = (
    <span className={`flex items-center gap-2 ${className}`}>
      {showPortrait && (
        <span aria-hidden="true" className="shrink-0">
          <BossPortrait
            bossName={bossName}
            size={portraitSize}
            variant={portraitVariant}
            showFallback={true}
          />
        </span>
      )}
      <span>{children || displayName}</span>
    </span>
  )

  if (pathname === '/boss') {
    return content
  }

  const stage = level && /^[MLERUC][1-9]\d*$/.test(level) ? level : null
  const target = stage
    ? 'level=' +
      stage +
      (prime ? '&report=primes&prime=' + encodeURIComponent(bossName) : '')
    : 'boss=' + encodeURIComponent(bossName)
  const href =
    '/boss?' +
    target +
    (season ? '&season=' + encodeURIComponent(season) : '') +
    (guild ? '&guild=' + encodeURIComponent(guild) : '')
  return (
    <Link
      href={href}
      className={`hover:underline hover:text-(--accent) transition-colors ${className}`}
      title={`View stats for ${displayName}`}
    >
      {content}
    </Link>
  )
}
