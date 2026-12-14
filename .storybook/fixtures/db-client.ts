import { bossScene, bossTable, bossRpc } from './boss-performance'
import { guildResultsExample } from './guild-results'
import { sampleHeroes } from './war-activity'
import {
  profileGrants,
  profileTable,
  profileScene,
  profilePasswordResult
} from './personal-profile'
/** Synthetic data for explicitly declared native stories.
 * This module is selected only by Storybook's resolver. Production uses the
 * real client. Unknown operations are unsupported. Simulated changes stay in
 * memory for the current example. No network or credentials are used here.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@tacticus/app-core/types'

import {
  performanceStory,
  performanceTable,
  performanceRpc
} from './performance'
import { settingsScene, settingsTable } from './guild-settings'
import { memberScene, memberTable, memberRpc } from './guild-members'
import { trendsScene, trendsTable, trendsRpc } from './guild-trends'
import { usageStory, usageRpc } from './token-usage'
import { guildTeamsScene, rosterResult } from './guild-teams'
import { reportStory, reportTable, reportRpc } from './player-reports'
import { exampleTeam } from './officer-review'
import { standingRpc, standingTable } from './standings'
import {
  clusterScene,
  clusterReportTable,
  clusterReportRpc
} from './cluster-analytics'
import { warRoomScene, roomCatalog } from './war-room'
import { combinationsCatalog, combinationsScene } from './war-combinations'
import { configScene, configTable } from './war-config'
import { mapScene, mapsTable } from './war-maps'
import { metricsScene, metricsTable } from './war-metrics'
import { detailScene } from './war-detail'
import { publicDirectory } from './public-guilds'
import { explorerScene, explorerQuery } from './war-explorer'
import { warReportScene, warReportsTable } from './war-reports'
import { managementStory, exampleCluster } from './cluster-management'
import { guideTeams } from './boss-guide'
import { raidLog } from './raid-log'

function atlasScene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('ui-meta-atlas--') ? id.split('--')[1] : null
}

function standingsStory() {
  const id = new URLSearchParams(window.location.search).get('id')
  return id?.startsWith('ui-season-standings--') ? id : null
}
const raidStory = () => {
  const id = new URLSearchParams(window.location.search).get('id')
  return id?.startsWith('ui-raid-command--') ? id : null
}

function scene() {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  if (
    !id.startsWith('navigation-mobile-nav--') &&
    !id.startsWith('ui-guild-briefing--') &&
    !id.startsWith('ui-sync-status--') &&
    !id.startsWith('ui-roster-collection--') &&
    !id.startsWith('ui-roster-development--') &&
    !id.startsWith('ui-raid-command--') &&
    !bossScene() &&
    !warRoomScene() &&
    !combinationsScene() &&
    !configScene() &&
    !mapScene() &&
    !metricsScene() &&
    !detailScene() &&
    !explorerScene() &&
    !warReportScene() &&
    !managementStory() &&
    !clusterScene() &&
    !atlasScene() &&
    !standingsStory() &&
    !performanceStory() &&
    !usageStory() &&
    !settingsScene() &&
    !memberScene() &&
    !trendsScene() &&
    !guildTeamsScene() &&
    !reportStory() &&
    id !== 'ui-mobile-primitives--corner-stack'
  )
    return null
  const inactive = id.endsWith('--inactive-account')
  const role =
    managementStory() ||
    clusterScene() ||
    (settingsScene() && !id.endsWith('--officer'))
      ? 'leader'
      : id.startsWith('ui-guild-briefing--officer') ||
          id.startsWith('ui-roster-development--') ||
          id.endsWith('--officer') ||
          (Boolean(standingsStory()) && !id.endsWith('--member')) ||
          (Boolean(configScene()) && !id.endsWith('--member')) ||
          (Boolean(mapScene()) && !id.endsWith('--member')) ||
          Boolean(usageStory()) ||
          Boolean(memberScene()) ||
          (Boolean(trendsScene()) && !id.endsWith('--member')) ||
          (Boolean(performanceStory()) && !id.endsWith('--member')) ||
          (Boolean(guildTeamsScene()) && !id.endsWith('--local')) ||
          id === 'ui-player-reports--lookup' ||
          id === 'ui-player-reports--comparison' ||
          id === 'ui-guild-briefing--daily' ||
          id === 'ui-roster-collection--member'
        ? 'officer'
        : 'member'
  return {
    inactive,
    role,
    userId: `example-${inactive ? 'inactive' : role}-user`
  }
}

/** Synthetic two-factor scenes for the sign-in stories; the story id picks the outcome. */
function mfaScene(): string | null {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  return id.startsWith('auth-two-factor--')
    ? id.slice('auth-two-factor--'.length)
    : null
}

/** Factor ids are UUIDs, as the code-check route requires; invented, never real. */
const EXAMPLE_FACTOR_ID = '00000000-0000-4000-8000-00000000f001'
const EXAMPLE_PENDING_FACTOR_ID = '00000000-0000-4000-8000-00000000f002'

const exampleFactor = {
  id: EXAMPLE_FACTOR_ID,
  factor_type: 'totp',
  status: 'verified',
  friendly_name: 'Authenticator app',
  created_at: '2030-01-02T00:00:00Z'
}

/**
 * Same shape as the pinned SDK: `all` holds every factor, the `totp` bucket only the
 * verified ones. Code checks go through the app's HTTP route, which the stories stub.
 */
const mfaApi = {
  getAuthenticatorAssuranceLevel: async () => ({
    data: { currentLevel: 'aal1', nextLevel: 'aal2' },
    error: null
  }),
  listFactors: async () => {
    const scene = mfaScene() ?? ''
    const enrolled =
      scene.startsWith('enrolled') ||
      scene.startsWith('challenge') ||
      profileScene() === 'password-code'
    const factors = enrolled ? [exampleFactor] : []
    return {
      data: { all: factors, totp: factors, phone: [], webauthn: [] },
      error: null
    }
  },
  enroll: async () => ({
    data: {
      id: EXAMPLE_PENDING_FACTOR_ID,
      type: 'totp',
      totp: {
        qr_code:
          "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='176' height='176' viewBox='0 0 8 8' shape-rendering='crispEdges'><rect width='8' height='8' fill='white'/><path d='M0 0h3v3H0zM5 0h3v3H5zM0 5h3v3H0zM4 4h1v1H4zM6 5h2v1H6zM5 7h1v1H5z'/></svg>",
        secret: 'JBSWY3DPEHPK3PXP',
        uri: ''
      }
    },
    error: null
  }),
  unenroll: async () => ({ data: {}, error: null })
}

function unsupported(): never {
  throw new Error('This Storybook data fixture does not admit that operation.')
}

function resolved<T>(data: T) {
  const result = Promise.resolve({ data, error: null, status: 200 })
  return Object.assign(result, {
    abortSignal: (_signal: AbortSignal) => result
  })
}

const client = {
  auth: {
    getUser: async () => ({
      data: { user: scene() ? { id: scene()!.userId } : null },
      error: null
    }),
    getSession: async () => ({
      data: { session: mfaScene() ? { access_token: 'example' } : null },
      error: null
    }),
    mfa: mfaApi,
    updateUser: async () => profilePasswordResult('change') ?? unsupported(),
    resetPasswordForEmail: async () =>
      profilePasswordResult('reset') ?? unsupported(),
    oauth: {
      listGrants: async () => profileGrants() ?? unsupported()
    },
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => (mfaScene() ? { error: null } : unsupported())
  },
  from(table: string) {
    if (table === 'public_guild_snapshots_explore') return publicDirectory()
    if (bossScene()) {
      const data = bossTable(table)
      if (data) return data
    }
    const profile = profileTable(table)
    if (profile) return profile
    if (warRoomScene() && table === 'hero_mappings') return roomCatalog()
    if (combinationsScene() && table === 'hero_mappings')
      return combinationsCatalog()
    if (configScene()) {
      const data = configTable(configScene(), table)
      if (data) return data
    }
    if (mapScene()) {
      const data = mapsTable(mapScene(), table)
      if (data) return data
    }
    if (metricsScene()) {
      const fixture = metricsTable(metricsScene(), table)
      if (fixture) return fixture
    }
    if (explorerScene() && table.startsWith('guild_war_'))
      return explorerQuery(table)
    if (warReportScene()) {
      const result = warReportsTable(warReportScene(), table)
      if (result) return result
    }
    if (managementStory() && table === 'clusters') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              managementStory() === 'identity-error'
                ? Promise.resolve({
                    data: null,
                    error: { message: 'Example interrupted' }
                  })
                : resolved(exampleCluster)
          })
        })
      }
    }
    if (clusterScene()) {
      const result = clusterReportTable(clusterScene(), table)
      if (result) return result
    }
    if (
      table === 'meta_teams' &&
      new URLSearchParams(window.location.search)
        .get('id')
        ?.startsWith('ui-boss-guide--')
    ) {
      return {
        select: () => ({
          order: () => ({ order: () => ({ eq: () => resolved(guideTeams) }) })
        })
      }
    }
    if (settingsScene()) {
      const fixture = settingsTable(table)
      if (fixture) return fixture
    }
    if (memberScene()) {
      const fixture = memberTable(table)
      if (fixture) return fixture
    }
    if (trendsScene()) {
      const fixture = trendsTable(table)
      if (fixture) return fixture
    }
    if (performanceStory()) {
      const fixture = performanceTable(table)
      if (fixture) return fixture
    }
    const report = reportStory()
    if (report) {
      const fixture = reportTable(report, table)
      if (fixture) return fixture
    }
    const standings = standingsStory()
    if (standings) {
      const fixture = standingTable(standings, table)
      if (fixture) return fixture
    }
    if (
      (detailScene().startsWith('activity-') ||
        new URLSearchParams(window.location.search)
          .get('id')
          ?.startsWith('wars-my-war--')) &&
      table === 'hero_mappings'
    )
      return { select: () => ({ order: () => resolved(sampleHeroes) }) }
    if (
      table === 'hero_mappings' &&
      new URLSearchParams(window.location.search)
        .get('id')
        ?.startsWith('ui-guild-briefing--officer')
    )
      return { select: () => ({ not: () => resolved(exampleTeam) }) }
    const raid = raidStory()
    if (raid) {
      if (table === 'EOT_GR_data') return raidLog(raid)
      if (table === 'meta_teams')
        return { select: () => ({ order: () => resolved([]) }) }
      if (table === 'guild_config')
        return {
          select: () => ({
            eq: () => ({
              single: () => resolved(null),
              abortSignal: () => ({ maybeSingle: () => resolved(null) })
            })
          })
        }
      if (table === 'player_mapping')
        return {
          select: () => ({
            eq: () => ({ eq: () => ({ in: () => resolved([]) }) })
          })
        }
      if (table === 'player_avatar_frames')
        return { select: () => resolved([]) }
    }
    if (
      new URLSearchParams(window.location.search)
        .get('id')
        ?.startsWith('ui-roster-collection--')
    ) {
      if (table === 'hero_mappings')
        return { select: () => ({ order: () => resolved([]) }) }
      if (table === 'meta_teams') {
        const ordered = { eq: () => resolved([]) }
        return { select: () => ({ order: () => ({ order: () => ordered }) }) }
      }
    }
    if (atlasScene() && table === 'guild_config')
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () => resolved(null),
            single: () =>
              resolved({
                guild_code: 'EXAMPLE',
                display_name: 'Example Vanguard',
                guild_tag: 'Example',
                cluster_code: null
              })
          })
        })
      }
    if (table !== 'player_with_cluster') return unsupported()
    const chain = {
      select(fields: string) {
        if (
          fields !==
            'guild_code, cluster_code, role, display_name, theme_preference' &&
          !(
            (standings ||
              atlasScene() ||
              performanceStory() ||
              clusterScene()) &&
            fields === 'cluster_code, guild_code'
          )
        )
          return unsupported()
        return chain
      },
      eq(key: string, value: string) {
        if (key !== 'user_id' || value !== scene()?.userId) return unsupported()
        return chain
      },
      single() {
        const current = scene()
        return resolved(
          !current ||
            current.inactive ||
            atlasScene() === 'no-guild' ||
            standings?.endsWith('--no-guild')
            ? null
            : {
                guild_code: 'EXAMPLE',
                cluster_code:
                  managementStory() ||
                  clusterScene() ||
                  standings ||
                  atlasScene() ||
                  report ||
                  (performanceStory() &&
                    !performanceStory().endsWith('--member'))
                    ? 'EX'
                    : null,
                role: current.role,
                display_name: 'Example Vanguard with a long display name',
                theme_preference: 'dark'
              }
        )
      }
    }
    return chain
  },
  rpc(name: string, args: Record<string, unknown>) {
    if (!scene()) return unsupported()
    const atlas = atlasScene()
    if (atlas && name === 'get_guild_meta_analysis')
      return guildResultsExample(atlas, args)
    if (bossScene()) {
      const data = bossRpc(name, args)
      if (data) return data
    }
    if (clusterScene()) {
      const result = clusterReportRpc(clusterScene(), name)
      if (result) return result
    }
    if (memberScene()) {
      const fixture = memberRpc(memberScene(), name, args)
      if (fixture) return fixture
    }
    if (trendsScene()) {
      const fixture = trendsRpc(trendsScene(), name, args)
      if (fixture) return fixture
    }
    if (usageStory()) {
      const fixture = usageRpc(name)
      if (fixture) return fixture
    }
    if (performanceStory()) {
      const fixture = performanceRpc(performanceStory(), name, args)
      if (fixture) return fixture
    }
    if (guildTeamsScene() && name === 'get_guild_team_roster')
      return rosterResult(guildTeamsScene(), args)
    const report = reportStory()
    if (report) {
      const fixture = reportRpc(report, name, args)
      if (fixture) return fixture
    }
    const standings = standingsStory()
    if (standings) {
      const fixture = standingRpc(standings, name)
      if (fixture) return fixture
    }
    if (raidStory() && name === 'get_player_performance_summary') {
      return { abortSignal: () => resolved([]) }
    }
    if (raidStory() && name === 'get_player_boss_performance')
      return resolved([])
    if (
      name === 'get_duplicate_display_labels' &&
      Object.keys(args).length === 0
    )
      return resolved([])
    if (
      name === 'get_distinct_seasons_for_guild' &&
      args.p_guild === 'EXAMPLE'
    ) {
      const id = new URLSearchParams(location.search).get('id')
      if (id === 'ui-sync-status--season-retry') {
        performance.mark('season-example:read')
        if (performance.getEntriesByName('season-example:read').length === 1) {
          return {
            abortSignal: async () => ({
              error: { message: 'Seasons unavailable in this example' },
              data: null,
              status: 503
            })
          }
        }
      }
      if (id === 'ui-sync-status--season-loading') {
        return {
          abortSignal: async () => {
            await new Promise((resolve) => setTimeout(resolve, 2200))
            return { data: ['112', '111'], error: null, status: 200 }
          }
        }
      }
      return resolved(['112', '111'])
    }
    return unsupported()
  }
}

export function dbClient(): SupabaseClient<Database> {
  return client as unknown as SupabaseClient<Database>
}

export const storageClient = unsupported
export function authenticatedDbClient() {
  if (reportStory().endsWith('--lap-failure')) return dbClient()
  return unsupported()
}
export async function assertClientSession() {
  if (
    !explorerScene() &&
    !bossScene() &&
    !clusterScene() &&
    !raidStory() &&
    !reportStory() &&
    !performanceStory() &&
    !trendsScene()
  )
    return unsupported()
}
