import { Chip } from '@tacticus/ui-kit'

/**
 * Unit level and ability levels as compact badges. Roster responses list
 * abilities as [active, passive]; the badge text is short ("A 35") and the
 * spoken text is complete ("Active ability level 35").
 */

const ABILITY_KINDS = [
  { short: 'A', spoken: 'Active' },
  { short: 'P', spoken: 'Passive' }
] as const

type AbilityLevel = { id: string; level: number }

function hasLevel(ability: AbilityLevel | undefined): ability is AbilityLevel {
  return Boolean(ability) && Number.isFinite(ability?.level)
}

export function LevelChip({
  level,
  className
}: {
  level: number
  className?: string
}) {
  return (
    <Chip className={className}>
      <span aria-hidden="true">Lv {level}</span>
      <span className="sr-only">Level {level}</span>
    </Chip>
  )
}

export function AbilityBadges({
  abilities,
  className
}: {
  abilities: AbilityLevel[]
  className?: string
}) {
  const shown = abilities.slice(0, 2)
  if (!shown.some(hasLevel)) return null
  return (
    <span className={`inline-flex items-center gap-1 ${className ?? ''}`}>
      {shown.map((ability, index) => {
        const kind = ABILITY_KINDS[index]
        return kind && hasLevel(ability) ? (
          <Chip key={ability.id}>
            <span aria-hidden="true">
              {kind.short} {ability.level}
            </span>
            <span className="sr-only">
              {kind.spoken} ability level {ability.level}
            </span>
          </Chip>
        ) : null
      })}
    </span>
  )
}
