'use client'

import { useEffect, useState, type SetStateAction } from 'react'
import { getRarityPrefix, type Rarity } from '@tacticus/app-core/rarity-utils'
import {
  readSelection,
  selectionURL,
  defaultRarities,
  type Selection
} from '../_utils/analysis'

export function useMetaFilterState(
  initialSeason: string,
  initialSelection?: Selection
) {
  const [choice, setChoice] = useState(
    () => initialSelection ?? readSelection(new URLSearchParams())
  )
  useEffect(() => {
    const restore = () =>
      setChoice(readSelection(new URLSearchParams(window.location.search)))
    if (!initialSelection) restore()
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [initialSelection])

  const change = (patch: Partial<Selection>) => {
    const next = { ...choice, ...patch }
    const url = new URL(window.location.href)
    url.searchParams.set('season', initialSeason)
    const target = selectionURL(url, next)
    if (
      target !==
      window.location.pathname + window.location.search + window.location.hash
    ) {
      window.history.pushState(window.history.state, '', target)
    }
    setChoice(next)
  }
  const setSelectedRarities = (selected: Rarity[]) => {
    const rarities = selected.length ? selected : defaultRarities
    const keep = rarities.some((r) =>
      choice.stage.startsWith(getRarityPrefix(r))
    )
    change({
      rarities,
      ...(keep ? {} : { stage: 'all', encounter: 0 }),
      categories: []
    })
  }
  const selectedMetaTeams = new Set(choice.categories)
  const setSelectedMetaTeams = (update: SetStateAction<Set<string>>) => {
    const values =
      typeof update === 'function' ? update(selectedMetaTeams) : update
    change({ categories: [...values] })
  }
  const reset = () =>
    change({ ...readSelection(new URLSearchParams()), view: choice.view })
  return {
    choice,
    change,
    reset,
    setSelectedRarities,
    selectedMetaTeams,
    setSelectedMetaTeams
  }
}
