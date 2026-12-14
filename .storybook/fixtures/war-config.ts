import { exampleTransfer } from './war-import'
import {
  resetPersonalTeams,
  personalTeamTable,
  personalRoster
} from './personal-lineups'
export function configScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  const key = 'ui-war-config--'
  return id.startsWith(key) ? id.slice(key.length) : ''
}
type Strategy = {
  preferred_battlefield_level: number | null
  strategy_notes: string
  auto_pick_battlefield_level: boolean
  war_notifications_enabled: boolean
  updated_at: string
}
const initial: Strategy = {
  preferred_battlefield_level: 4,
  strategy_notes:
    'Keep two slots open at HQ.\nCheck the defense plan before sign-up closes.',
  auto_pick_battlefield_level: false,
  war_notifications_enabled: true,
  updated_at: '2026-09-01T10:15:00Z'
}
let strategy: Strategy | null = null
let interrupted = false
export function resetConfigExample() {
  resetPersonalTeams(configScene())
  interrupted = false
  strategy = configScene() === 'new-guild' ? null : { ...initial }
}
export function configTable(scene: string, table: string) {
  if (table !== 'guild_war_settings') return personalTeamTable(scene, table)
  let mode: 'read' | 'insert' | 'update' = 'read'
  let patch: Partial<Strategy> = {}
  let version: string | null | undefined
  const result = async () => {
    if (scene === 'member') return { data: null, error: null }
    if (scene === 'pending') return new Promise<never>(() => {})
    if (
      !interrupted &&
      ((scene === 'retry' && mode === 'read') ||
        (scene === 'save-error' && mode !== 'read'))
    ) {
      interrupted = true
      return { data: null, error: new Error('Example interrupted') }
    }
    if (mode === 'read') return { data: strategy, error: null }
    if (scene === 'conflict' && !interrupted) {
      interrupted = true
      strategy = {
        ...initial,
        strategy_notes: 'New plan from another officer.',
        updated_at: '2026-09-01T10:25:00Z'
      }
    }
    if (mode === 'insert' && strategy)
      return { data: null, error: { code: '23505' } }
    if (mode === 'update' && version !== strategy?.updated_at)
      return { data: null, error: null }
    strategy = {
      ...(strategy ?? initial),
      ...patch,
      updated_at: new Date().toISOString()
    }
    return { data: strategy, error: null }
  }
  const builder = {
    select: () => builder,
    eq: (key: string, value: string) => {
      if (key === 'updated_at') version = value
      return builder
    },
    is: (key: string, value: null) => {
      if (key === 'updated_at') version = value
      return builder
    },
    insert: (values: Partial<Strategy>) => {
      mode = 'insert'
      patch = values
      return builder
    },
    update: (values: Partial<Strategy>) => {
      mode = 'update'
      patch = values
      return builder
    },
    single: result,
    maybeSingle: result
  }
  return builder
}
export function configRead(url: URL, init?: RequestInit) {
  if (url.pathname.startsWith('/api/guild-war/'))
    return exampleTransfer(configScene(), url, init)
  if (url.pathname === '/api/player/roster')
    return personalRoster(configScene())
  return Response.json({})
}
