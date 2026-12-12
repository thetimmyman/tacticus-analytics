'use client'

import Link from 'next/link'
import {
  ArrowUpRight,
  Clock,
  Ban,
  Map,
  Users,
  ExternalLink
} from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import type { Boss } from '../types'

const BANNED_FACTION_DISPLAY: Record<string, string> = {
  ThousandSons: 'Thousand Sons',
  DarkAngels: 'Dark Angels',
  DeathGuard: 'Death Guard',
  Necrons: 'Necrons',
  Orks: 'Orks',
  Aeldari: 'Aeldari',
  AdeptusMechanicus: 'Adeptus Mechanicus',
  Tau: "T'au Empire",
  AstraMilitarum: 'Astra Militarum',
  Tyranids: 'Tyranids',
  ImperialFists: 'Imperial Fists'
}

export function excludedFaction(boss: Boss) {
  return BANNED_FACTION_DISPLAY[boss.bannedFaction] || boss.bannedFaction
}

export function BossCard({
  boss,
  separateWindow
}: {
  boss: Boss
  separateWindow: boolean
}) {
  const bannedDisplay = excludedFaction(boss)
  const Action = separateWindow ? ExternalLink : ArrowUpRight
  return (
    <Link
      href={`/boss-playbooks/${boss.id}`}
      target={separateWindow ? '_blank' : undefined}
      rel={separateWindow ? 'noopener noreferrer' : undefined}
      className="group flex min-w-0 flex-col gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) hover:border-accent-wh40k hover:bg-(--hover-bg) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--primary)"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="shrink-0">
          <BossPortrait
            bossName={boss.name}
            lookupName={boss.id}
            size="medium"
            variant="portrait"
          />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold leading-tight wrap-anywhere text-primary-wh40k">
            {boss.name}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-secondary-wh40k">
            <Ban className="size-3.5 shrink-0" aria-hidden /> No {bannedDisplay}
          </p>
        </div>
        <Action
          aria-hidden
          className="size-4 shrink-0 self-start text-secondary-wh40k group-hover:text-primary-wh40k"
        />
        {separateWindow && <span className="sr-only">Opens in a new tab</span>}
      </div>
      <p className="flex-1 text-sm leading-snug text-primary-wh40k">
        {boss.coreMechanic}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-(--card-border) pt-2 text-xs font-medium text-secondary-wh40k">
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden className="size-3.5" />
          {boss.turnLimit} turns
        </span>
        <span className="inline-flex items-center gap-1">
          <Map aria-hidden className="size-3.5" />
          {boss.boards.length} {boss.boards.length === 1 ? 'map' : 'maps'}
        </span>
        {boss.primesPlaybook && (
          <span className="inline-flex items-center gap-1">
            <Users aria-hidden className="size-3.5" />
            Primes
          </span>
        )}
      </div>
    </Link>
  )
}
