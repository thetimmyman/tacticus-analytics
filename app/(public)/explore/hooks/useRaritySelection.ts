import { useState, useMemo, useCallback } from 'react'
import {
  RARITY_HIERARCHY,
  sortRaritiesByHierarchy,
  type Rarity
} from '@tacticus/app-core/rarity-utils'
import type { GuildData } from '../types'

export function useRaritySelection(guilds: GuildData[]) {
  const [override, select] = useState<Rarity[] | null>(null)
  // A directory summary deliberately omits the hits. Offer all game rarities
  // without presenting zero counts for records we haven't loaded.
  const availableRarities = useMemo(
    () =>
      guilds.some((row) => row.detailsDeferred)
        ? RARITY_HIERARCHY
        : sortRaritiesByHierarchy(
            Array.from(new Set(guilds.flatMap((row) => row.available_rarities)))
          ),
    [guilds]
  )
  const defaultRarities = availableRarities.slice(0, 2)
  const selectedRarities = override?.filter((rarity) =>
    availableRarities.includes(rarity)
  )
  const customRarity =
    !!selectedRarities?.length &&
    (selectedRarities.length !== defaultRarities.length ||
      selectedRarities.some((r) => !defaultRarities.includes(r)))
  const handleRarityReset = useCallback(() => select(null), [])
  return {
    availableRarities,
    defaultRarities,
    selectedRarities: customRarity ? selectedRarities : defaultRarities,
    customRarity,
    handleRarityReset,
    handleRarityChange: select
  }
}
