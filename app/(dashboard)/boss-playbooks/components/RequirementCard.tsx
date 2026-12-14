'use client'

import { BadgeCheck, Building2, Globe, Pencil, Star, Users } from 'lucide-react'
import type { HeroRequirement } from '@/app/lib/meta/roster-strength'
import { useHeroCatalog } from '@/app/lib/catalogs'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import {
  levelFields,
  scopeFor,
  scopeLabel,
  type HeroDraft,
  type RequirementEntry
} from './min-requirements/requirements-shared'

export function HeroSummary({ hero }: { hero: HeroRequirement | HeroDraft }) {
  const { data } = useHeroCatalog()
  const { portraitUrl, displayName, fallbackBadge } = resolveHeroPortrait(
    hero.hero_name,
    data
  )
  const levels = levelFields.filter(
    ({ key }) => hero[key] != null && hero[key] !== ''
  )
  const hasMinimum = Boolean(hero.min_rank || hero.min_rarity || levels.length)
  return (
    <span className="flex min-w-0 items-start gap-2 text-left text-sm font-normal">
      {portraitUrl ? (
        <img
          src={portraitUrl}
          alt=""
          className="size-10 shrink-0 rounded-lg border border-(--card-border) object-cover"
          width={40}
          height={40}
          loading="lazy"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-lg border border-(--card-border) bg-(--card-bg) text-xs font-semibold text-secondary-wh40k"
        >
          {fallbackBadge || '?'}
        </span>
      )}
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block font-semibold wrap-anywhere text-primary-wh40k">
          {displayName || 'New hero'}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs wrap-anywhere text-secondary-wh40k">
          {hero.min_rank && (
            <span className="font-medium text-primary-wh40k">
              {hero.min_rank}
            </span>
          )}
          {hero.min_rarity && <span>{hero.min_rarity}</span>}
          {levels.map(({ key, label }) => (
            <span
              key={key}
              className="inline-flex min-w-0 items-center gap-1 tabular-nums"
            >
              {key === 'min_stars' ? (
                <>
                  <Star aria-hidden className="size-3.5" />
                  <span className="sr-only">{label}</span>
                </>
              ) : (
                label
              )}
              <span className="font-semibold text-primary-wh40k">
                {hero[key]}
              </span>
            </span>
          ))}
          {!hasMinimum && <span>No minimum set</span>}
        </span>
        {hero.notes && (
          <span className="block text-xs leading-relaxed wrap-anywhere whitespace-pre-line text-secondary-wh40k">
            {hero.notes}
          </span>
        )}
      </span>
    </span>
  )
}

const scopeIcons = { guild: Building2, cluster: Users, global: Globe }

export default function RequirementCard({
  requirement,
  onEdit
}: {
  requirement: RequirementEntry
  onEdit?: () => void
}) {
  const scope = scopeFor(requirement)
  const name = requirement.team_name || 'Unclassified team'
  const Icon = scopeIcons[scope]
  // Saved lists may predate the editor’s duplicate-name check.
  const counts = new Map<string, number>()
  const units = requirement.hero_requirements.map((hero) => {
    const name = hero.hero_name?.trim() || ''
    const number = (counts.get(name) ?? 0) + 1
    counts.set(name, number)
    return { hero, key: name + '-' + number }
  })
  return (
    <li className="min-w-0 space-y-2 border-b border-(--card-border) py-3 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-[1_1_10rem]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-secondary-wh40k">
            <span className="inline-flex items-center gap-1">
              <Icon aria-hidden className="size-3.5" />
              {scopeLabel[scope]}
            </span>
            {requirement.difficulty && (
              <span className="wrap-anywhere">{requirement.difficulty}</span>
            )}
            {requirement.is_verified && (
              <span className="inline-flex items-center gap-1">
                <BadgeCheck className="size-4 text-(--success)" aria-hidden />
                Verified
              </span>
            )}
          </div>
          <h4 className="mt-0.5 text-base font-bold wrap-anywhere text-primary-wh40k">
            {name}
          </h4>
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={'Edit ' + name + ' ' + scope + ' requirements'}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)"
          >
            <Pencil className="size-4" aria-hidden />
            Edit
          </button>
        )}
      </div>
      {requirement.overall_notes && (
        <p className="border-l-2 border-(--accent) pl-2 text-sm wrap-anywhere whitespace-pre-line text-secondary-wh40k">
          {requirement.overall_notes}
        </p>
      )}
      {requirement.hero_requirements.length > 0 ? (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-1.5">
          {units.map(({ hero, key }) => (
            <li
              key={key}
              className="min-w-0 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-2"
            >
              <HeroSummary hero={hero} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-secondary-wh40k">No hero minimums set.</p>
      )}
    </li>
  )
}
