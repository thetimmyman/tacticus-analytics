'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { ClipboardList, Shield, Sword } from 'lucide-react'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import type { Choice } from '../../_components/combinations'
import SideTogglePills from '../../_components/SideTogglePills'

export function LineupsSubnav({ choice }: { choice?: Choice }) {
  const path = usePathname()
  const season = useSearchParams().get('season')
  const heroes = path.endsWith('/attackers') || path.endsWith('/defenders')
  const side =
    path.endsWith('/defenders') || path.endsWith('/defense')
      ? 'defense'
      : 'offense'
  const items = [
    {
      route: side,
      label: 'Compositions',
      Icon: ClipboardList,
      active: !heroes
    },
    {
      route: 'attackers',
      label: 'Offense Heroes',
      Icon: Sword,
      active: path.endsWith('/attackers')
    },
    {
      route: 'defenders',
      label: 'Defense Heroes',
      Icon: Shield,
      active: path.endsWith('/defenders')
    }
  ]
  return (
    <div
      data-testid="lineups-subnav-row"
      className="min-w-0 space-y-(--kit-gap)"
    >
      <nav
        aria-label="Lineups sections"
        className="grid grid-cols-3 gap-0.5 rounded-lg border border-(--card-border) bg-(--surface-well) p-0.5 sm:inline-grid"
      >
        {items.map(({ route, label, Icon, active }) => (
          <Link
            key={route}
            aria-current={active ? 'page' : undefined}
            href={getHrefWithSeason('/wars/lineups/' + route, season)}
            className={
              'inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-md border px-0.5 py-1 text-center text-xs leading-tight sm:px-4 sm:text-sm ' +
              (active
                ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] bg-(--card-bg) font-semibold text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'
                : 'border-transparent font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k')
            }
          >
            <Icon aria-hidden className="hidden size-4 shrink-0 sm:block" />
            {label}
          </Link>
        ))}
      </nav>
      {!heroes && (
        <SideTogglePills
          active={side}
          basePath="/wars/lineups"
          choice={choice}
          season={season}
        />
      )}
    </div>
  )
}
