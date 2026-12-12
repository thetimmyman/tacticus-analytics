'use client'

import Link from 'next/link'
import {
  createContext,
  useContext,
  isValidElement,
  cloneElement,
  type ReactNode,
  type ReactElement
} from 'react'
import { usePathname } from 'next/navigation'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'

// The personal stats route always shows the signed-in player. Only
// officer and leader searches resolve to a different player's report.
// This controls navigation only. The destination enforces its own access.
const LookupLinks = createContext(true)

export function PlayerLinkScope({
  role,
  children
}: {
  role?: string | null
  children: ReactNode
}) {
  return (
    <LookupLinks.Provider value={role === 'officer' || role === 'leader'}>
      {children}
    </LookupLinks.Provider>
  )
}

interface PlayerLinkProps {
  playerName: string
  /** Omit standalone actions when a label alone has no meaning. */
  hideWhenUnavailable?: boolean
  season?: string
  guild?: string
  className?: string
  children?: React.ReactNode
}

export function PlayerLink({
  playerName,
  hideWhenUnavailable = false,
  season,
  guild,
  className = '',
  children
}: PlayerLinkProps) {
  const canLookup = useContext(LookupLinks)
  const pathname = usePathname()
  const { labelFor } = useMemberLabels()

  // Show the friendly label ("SharedName (GUILD_B)"); href and tooltip keep the raw
  // playerName so `?search=` resolves. Only plain-string children are relabelled.
  const friendlyLabel = labelFor(playerName)
  const relabel = (node: ReactNode): ReactNode => {
    if (node == null) return friendlyLabel
    // Resolve by lookup key: callers often abbreviate the visible name.
    if (friendlyLabel === playerName) return node
    if (typeof node === 'string') return friendlyLabel
    if (isValidElement(node)) {
      const el = node as ReactElement<{ children?: ReactNode }>
      if (typeof el.props.children === 'string') {
        return cloneElement(el, {}, friendlyLabel)
      }
    }
    return node
  }
  const labelledText = relabel(children)

  if (
    !canLookup ||
    pathname === '/player-stats' ||
    pathname === '/guild-ops/player-lookup'
  ) {
    return hideWhenUnavailable ? null : (
      <span className={className}>{labelledText}</span>
    )
  }

  const href =
    '/player-stats?search=' +
    encodeURIComponent(playerName) +
    (season ? '&season=' + encodeURIComponent(season) : '') +
    (guild ? '&guild=' + encodeURIComponent(guild) : '')
  return (
    <Link
      href={href}
      className={`hover:underline hover:text-(--accent) transition-colors ${className}`}
      title={`View stats for ${friendlyLabel}`}
    >
      {labelledText}
    </Link>
  )
}
