'use client'
import Link from 'next/link'
import { ArrowUpRight, ChevronDown, Pencil, Trash } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { analysisHref } from '@/app/lib/war/team-analysis'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import type { HeroCatalog } from '@/app/lib/catalogs'
import type { RosterHero } from '@/app/lib/hooks/shared/types'
import HeroCard from './HeroCard'
import type { MetaTeam, TeamReadiness } from './types'

type Team = Pick<MetaTeam, 'heroes' | 'name' | 'side'>
export type TeamRoster = {
  catalog: HeroCatalog | undefined
  getHeroById: (unitId: string) => RosterHero | undefined
  rosterStatus: 'loading' | 'error' | 'ready'
  raidSeason?: string | null
}

export function Formation({
  team,
  readiness,
  info
}: {
  team: Team
  readiness?: TeamReadiness
  info: TeamRoster & {
    usedByUnit?: Map<string, number>
    minRankIndex?: number | null
  }
}) {
  const missing = new Set(readiness?.missing_units?.map((m) => m.unitId))
  const heroes = [
    ...team.heroes.filter((h) => h.role === 'core'),
    ...team.heroes.filter((h) => h.role === 'flex')
  ]
  const machines = team.heroes.filter((h) => h.role === 'mow')
  const cards = (items: MetaTeam['heroes']) => (
    <div
      className={
        'grid items-stretch justify-items-center gap-1 ' +
        (items.length === 6
          ? 'grid-cols-3 @min-[17.75rem]:grid-cols-6'
          : items.length === 5
            ? 'grid-cols-3 @min-[14.75rem]:grid-cols-5'
            : 'grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))]')
      }
    >
      {items.map((h) => (
        <HeroCard
          compact
          key={h.unitId}
          unitId={h.unitId}
          role={h.role}
          catalog={info.catalog}
          usedCount={info.usedByUnit?.get(h.unitId) ?? 0}
          notReady={missing.has(h.unitId)}
          rosterHero={info.getHeroById(h.unitId)}
          rosterStatus={info.rosterStatus}
          floorRankIndex={info.minRankIndex}
        />
      ))}
    </div>
  )
  return (
    <div className="@container min-w-0 space-y-1">
      {cards([...heroes.slice(0, 5), ...machines])}
      {heroes.length > 5 && (
        <details className="group">
          <summary
            aria-label={
              'More heroes (' + (heroes.length - 5) + ') for ' + team.name
            }
            className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-md text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
          >
            More heroes ({heroes.length - 5}){' '}
            <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
          </summary>
          {cards(heroes.slice(5))}
        </details>
      )}
    </div>
  )
}

export function TeamActions<T extends Team>({
  team,
  info
}: {
  team: T
  info: Pick<TeamRoster, 'catalog' | 'raidSeason'> & {
    readinessAvailable?: boolean
    disabled?: boolean
  } & (
      | { canEdit: false }
      | {
          canEdit: boolean
          onEdit: (value: T) => void
          onDelete: (value: T) => void
        }
    )
}) {
  const link =
    team.side === 'offense' && info.readinessAvailable !== false
      ? analysisHref(
          team.heroes
            .filter((h) => h.role !== 'mow')
            .map(
              (h) =>
                resolveHeroPortrait(h.unitId, info.catalog).hero?.unitId ??
                h.unitId
            ),
          info.raidSeason ?? null
        )
      : undefined
  if (!link && !info.canEdit) return null
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {link && (
        <Link
          aria-label={'Analyze ' + team.name}
          href={link}
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-xs font-semibold text-primary-wh40k hover:underline"
        >
          Analyze <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      )}
      {info.canEdit && (
        <>
          <Button
            type="button"
            variant="ghost"
            className="size-11 min-h-11 shrink-0 p-0!"
            aria-label={'Edit ' + team.name}
            title={'Edit ' + team.name}
            disabled={info.disabled}
            onClick={() => info.onEdit(team)}
          >
            <Pencil aria-hidden className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="size-11 min-h-11 shrink-0 p-0!"
            aria-label={'Delete ' + team.name}
            title={'Delete ' + team.name}
            disabled={info.disabled}
            onClick={() => info.onDelete(team)}
          >
            <Trash aria-hidden className="size-4" />
          </Button>
        </>
      )}
    </div>
  )
}
