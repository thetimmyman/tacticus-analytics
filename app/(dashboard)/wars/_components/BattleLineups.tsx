import type { RecentAttempt, Unit } from '../_types'
import { useHeroCatalog } from '@/app/lib/catalogs/heroes'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import { useCallback } from 'react'
import {
  UnitRow,
  UnitPortrait,
  anyUnitHasHpAfter,
  isUnitDefeatedByHp,
  lineupEntries
} from './war-shared'
const formatHp = new Intl.NumberFormat('en-US').format
export function useLineup() {
  const { data: catalog } = useHeroCatalog()
  return useCallback(
    (units: Unit[]) => {
      if (!catalog) return units
      return units.map((unit) => {
        const { hero, displayName, portraitUrl } = resolveHeroPortrait(
          unit.id,
          catalog
        )
        return hero
          ? {
              ...unit,
              name: displayName,
              portraitUrl: portraitUrl || unit.portraitUrl
            }
          : unit
      })
    },
    [catalog]
  )
}
export function LineupStrip({
  units,
  down = false
}: {
  units: Unit[]
  down?: boolean
}) {
  return units.length ? (
    <div className="shrink-0 pb-2 text-primary-wh40k">
      <UnitRow size="sm" units={units.slice(0, 5)} allDefeated={down} />
    </div>
  ) : (
    <span className="text-xs text-secondary-wh40k">Lineup unavailable</span>
  )
}

function Squad({
  title,
  person,
  units,
  defeated = false
}: {
  title: string
  person: RecentAttempt['attacker']
  units: Unit[]
  defeated?: boolean
}) {
  const anyHp = anyUnitHasHpAfter(units)
  return (
    <section className="min-w-0">
      <h3 className="text-xs font-semibold text-secondary-wh40k">{title}</h3>
      <p className="mt-1 font-semibold wrap-anywhere">{person.name}</p>
      <p className="text-sm text-secondary-wh40k wrap-anywhere">
        {person.guildTag}
      </p>
      {units.length > 0 ? (
        <ul className="mt-2 divide-y divide-(--card-border) border-y border-(--card-border)">
          {lineupEntries(units).map(({ unit, key }) => {
            const down = defeated || isUnitDefeatedByHp(unit, anyHp)
            const hp = down
              ? 'Defeated'
              : unit.remainingHp == null
                ? 'HP unavailable'
                : formatHp(unit.remainingHp) +
                  (unit.startingHp != null
                    ? ' / ' + formatHp(unit.startingHp)
                    : '') +
                  ' HP left'
            return (
              <li key={key} className="flex min-h-14 items-center gap-2 py-1.5">
                <div aria-hidden="true" className="shrink-0 pb-1">
                  <UnitPortrait unit={unit} isDefeated={down} size="sm" />
                </div>
                <span className="min-w-0 wrap-anywhere text-sm">
                  <span className="block font-semibold">{unit.name}</span>
                  <span className="text-xs text-secondary-wh40k tabular-nums">
                    {hp}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-secondary-wh40k">Lineup unavailable.</p>
      )}
    </section>
  )
}

export function BattleLineups({
  attacker,
  defender,
  attackerUnits,
  defenderUnits,
  cleared
}: Pick<
  RecentAttempt,
  'attacker' | 'defender' | 'attackerUnits' | 'defenderUnits'
> & { cleared: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-3 min-[365px]:grid-cols-2 sm:gap-5">
      <Squad title="Attacker" person={attacker} units={attackerUnits} />
      <Squad
        title="Defender"
        person={defender}
        units={defenderUnits}
        defeated={cleared}
      />
    </div>
  )
}
