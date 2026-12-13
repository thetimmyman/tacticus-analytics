'use client'

import { useEffect, useState } from 'react'
import { dbClient } from '@/app/lib/db/client'
import { guildRosterQuery } from '@/app/lib/data/guild-roster'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import {
  changedKeys,
  readPreferences,
  type Mapping,
  type Preferences
} from './model'

export interface BossFavoritesProps {
  playerId: string
  guildCode: string
  local?: boolean
  currentPreferences?: Preferences
  onUpdate?: (preferences: Preferences) => void
}

type Loaded =
  | { kind: 'loading' | 'error' }
  | { kind: 'ready'; catalog: Mapping[]; saved: Preferences }

async function readCurrent({
  guildCode,
  playerId,
  local,
  currentPreferences
}: BossFavoritesProps) {
  if (currentPreferences && Object.keys(currentPreferences).length)
    return readPreferences(currentPreferences)
  const client = dbClient()
  const query = local
    ? client
        .from(CURRENT_USER_PLAYER_MAPPING)
        .select('boss_preferences')
        .eq('guild_code', guildCode)
        .eq('is_current', true)
    : guildRosterQuery(client, guildCode, 'boss_preferences')
  const { data, error } = await query.eq('player_id', playerId).single()
  if (error || !data) throw new Error('Could not read preferences')
  return readPreferences(data.boss_preferences)
}

export function useBossPreferences({
  playerId,
  guildCode,
  local,
  currentPreferences,
  onUpdate
}: BossFavoritesProps) {
  const [state, setState] = useState<Loaded>({ kind: 'loading' })
  const [draft, setDraft] = useState<Preferences>({})
  const [attempt, retry] = useState(0)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle'
  )

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [catalog, saved] = await Promise.all([
          dbClient()
            .from('boss_mapping')
            .select('boss_type,boss_name,encounter_index')
            .order('boss_type'),
          readCurrent({ playerId, guildCode, local, currentPreferences })
        ])
        if (!active) return
        if (catalog.error || !catalog.data)
          throw new Error('Could not load bosses')
        setDraft(saved)
        setState({ kind: 'ready', saved, catalog: catalog.data })
      } catch {
        if (active) setState({ kind: 'error' })
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [attempt, guildCode, playerId, local, currentPreferences])

  function reload() {
    setState({ kind: 'loading' })
    retry((n) => n + 1)
  }
  function edit(next: Preferences) {
    if (status === 'saving') return
    setStatus('idle')
    setDraft(next)
  }

  async function save() {
    if (
      state.kind !== 'ready' ||
      status === 'saving' ||
      !changedKeys(state.saved, draft).length
    )
      return
    setStatus('saving')
    try {
      const { data, error } = await dbClient()
        .from(local ? CURRENT_USER_PLAYER_MAPPING : 'player_mapping')
        .update({
          boss_preferences: draft,
          ...(local ? {} : { preferences_updated_at: new Date().toISOString() })
        })
        .eq('player_id', playerId)
        .eq('guild_code', guildCode)
        .eq('is_current', true)
        .select('boss_preferences')
      if (error || data?.length !== 1 || !data[0])
        throw new Error('Update unconfirmed')
      const saved = readPreferences(data[0].boss_preferences)
      if (changedKeys(saved, draft).length) throw new Error('Choices differ')
      setState({ ...state, saved })
      setStatus('saved')
      onUpdate?.(saved)
    } catch {
      setStatus('error')
    }
  }
  return { state, status, draft, edit, save, reload }
}
