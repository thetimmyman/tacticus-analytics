import Link from 'next/link'
import { BarChart3, ExternalLink } from 'lucide-react'

export const rosterActionClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) bg-(--card-bg) px-2.5 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg) hover:filter-none disabled:opacity-50'

export function RosterLinks({
  guildCode,
  playerName,
  planner,
  personal = false
}: {
  guildCode?: string | null
  playerName: string
  planner: string | null
  personal?: boolean
}) {
  return (
    <>
      {guildCode && (
        <Link
          href={`/player-stats?player=${encodeURIComponent(playerName)}&guild=${encodeURIComponent(guildCode)}`}
          className={rosterActionClass}
        >
          <BarChart3 className="size-4" aria-hidden="true" />
          {personal ? 'My stats' : 'Player stats'}
        </Link>
      )}
      {planner && (
        <a
          href={planner}
          target="_blank"
          rel="noopener noreferrer"
          className={rosterActionClass}
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          Planner<span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </>
  )
}
