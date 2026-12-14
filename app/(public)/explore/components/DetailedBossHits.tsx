'use client'

import { useId, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button, Chip } from '@tacticus/ui-kit'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { isGuildUuid } from '@/app/lib/format/guild'
import {
  encounters,
  encounterName,
  displayDamage,
  present
} from '../explore-model'
import type { BossHit } from '../types'

type Group = ReturnType<typeof encounters>[number]

function damage(hit: BossHit) {
  return hit.isObfuscated
    ? displayDamage(hit.damage, true)
    : present(hit.damage)
}

function Tier({ hit }: { hit: BossHit }) {
  return (
    <span className="text-xs text-secondary-wh40k">
      {hit.tier != null ? 'Tier ' + hit.tier : 'Tier unknown'}
      {hit.metaTeam && hit.metaTeam !== 'Other' ? ' · ' + hit.metaTeam : ''}
    </span>
  )
}
function name(hit: BossHit) {
  return !hit.player || isGuildUuid(hit.player) ? 'Unknown player' : hit.player
}
function Fight({ group }: { group: Group }) {
  const [open, toggle] = useState(false)
  const id = useId()
  const best = group.hits[0]!
  const role = encounterName(group.slot)
  const repeats = group.hits.length > 1
  const label = group.stage + ' ' + role + ' ' + group.boss
  return (
    <li className="flex min-w-0 flex-col justify-between rounded-lg border border-(--card-border) bg-(--card-bg) p-2.5 text-primary-wh40k">
      <div className="flex min-w-0 items-center gap-2">
        <BossPortrait
          bossName={best.boss}
          size="medium"
          variant="portrait"
          className="shrink-0"
        />
        <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
            <Chip tone={group.slot === 0 ? 'accent' : 'neutral'}>
              {group.stage}
            </Chip>
            {role}
          </div>
          <p className="text-sm font-semibold">{group.boss}</p>
          <div className="flex flex-wrap justify-between gap-x-1 text-sm">
            <span className="text-secondary-wh40k">{name(best)}</span>
            <strong className="tabular-nums">{damage(best)}</strong>
          </div>
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 wrap-anywhere">
        <Tier hit={best} />
        {repeats && (
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold hover:bg-(--hover-bg)"
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            aria-label={
              (open
                ? 'Hide hits for '
                : 'Show all ' + group.hits.length + ' hits for ') + label
            }
            onClick={() => toggle(!open)}
          >
            {open ? 'Hide hits' : 'All ' + group.hits.length + ' hits'}
            {open ? (
              <ChevronUp aria-hidden="true" className="size-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-4" />
            )}
          </button>
        )}
      </div>
      {open && (
        <ol
          id={id}
          aria-label={'Hits for ' + label}
          className="mt-1 divide-y divide-(--card-border) border-t border-(--card-border)"
        >
          {group.hits.map((hit) => (
            <li
              key={hit.key}
              className="flex flex-wrap items-center justify-between gap-x-2 py-1.5 text-sm"
            >
              <span className="flex min-w-0 flex-col wrap-anywhere">
                <span>{name(hit)}</span>
                <Tier hit={hit} />
              </span>
              <strong className="tabular-nums">{damage(hit)}</strong>
            </li>
          ))}
        </ol>
      )}
    </li>
  )
}

export function DetailedBossHits({
  bossHits,
  selectedRarities,
  defaultRarities,
  availableRarities,
  custom = false,
  reset
}: {
  bossHits: BossHit[]
  selectedRarities: Rarity[]
  defaultRarities: Rarity[]
  availableRarities: Rarity[]
  custom?: boolean
  reset?: () => void
}) {
  const requested = selectedRarities.length ? selectedRarities : defaultRarities
  const available = requested.filter((r) => availableRarities.includes(r))
  const visible =
    custom || available.length ? available : availableRarities.slice(0, 2)
  const groups = encounters(bossHits, visible, !custom)
  if (!groups.length)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-secondary-wh40k">
        {custom
          ? 'No public hits at the selected rarities.'
          : 'No boss hits shared for this snapshot.'}
        {custom && reset && (
          <Button variant="outline" className="min-h-11" onClick={reset}>
            Show available hits
          </Button>
        )}
      </div>
    )
  const total = groups.reduce((n, g) => n + g.hits.length, 0)
  return (
    <section aria-label="Boss highlights" className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h4 className="text-base font-bold text-primary-wh40k">
          Best hits by encounter
        </h4>
        <p className="text-xs text-secondary-wh40k">
          {[
            ...visible,
            total + (total === 1 ? ' public hit' : ' public hits')
          ].join(' · ')}
        </p>
      </div>
      <ul className="grid min-w-0 gap-2 has-[[aria-expanded=true]]:items-start md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <Fight key={group.key} group={group} />
        ))}
      </ul>
    </section>
  )
}
